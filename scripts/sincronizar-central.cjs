"use strict";

const { isDeepStrictEqual } = require("node:util");

function credencial(valor, projeto) {
  if (!valor) throw new Error("Credencial ausente.");
  const dados = JSON.parse(valor);
  if (dados.project_id !== projeto || dados.type !== "service_account" ||
      !dados.client_email || !dados.private_key) {
    throw new Error("Credencial incompatível com o projeto.");
  }
  return dados;
}

function texto(v, max = 300) {
  return String(v ?? "").slice(0, max);
}

function numero(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function dataSegura(v) {
  if (!v) return null;
  if (typeof v.toDate === "function") return v;
  if (v instanceof Date) return v;
  if (typeof v === "string") {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function lista(v) {
  if (Array.isArray(v)) return v;
  if (v && typeof v === "object") {
    return Object.values(v);
  }
  return [];
}

function equipesResumidas(dados) {
  const fonte =
    dados.teams ??
    dados.equipes ??
    dados.times ??
    [];

  return lista(fonte).slice(0, 100).map((e, i) => {
    if (typeof e === "string") {
      return {
        nome: texto(e, 100),
        posicao: i + 1,
        pontos: 0,
        kills: 0
      };
    }

    if (!e || typeof e !== "object") {
      return {
        nome: "Equipe " + (i + 1),
        posicao: i + 1,
        pontos: 0,
        kills: 0
      };
    }

    return {
      nome: texto(
        e.name ?? e.nome ?? e.tag ??
        e.teamName ?? "Equipe " + (i + 1),
        100
      ),
      posicao: numero(
        e.position ?? e.posicao ?? e.rank ?? i + 1
      ),
      pontos: numero(
        e.points ?? e.pontos ?? e.totalPoints ?? 0
      ),
      kills: numero(
        e.kills ?? e.abates ?? e.totalKills ?? 0
      )
    };
  });
}

// Cada projeção limita os dados transferidos. As leituras continuam por documento.
const fontes = {
  users: {
    destino: "portalUsers",
    campos: ["name", "displayName", "email", "createdAt", "lastLoginAt"],
    mapa(id, d) {
      return ["analista_" + id, {
        portal: "analista", sourceUid: id, provider: "firebase",
        displayName: texto(d.name ?? d.displayName),
        email: texto(d.email),
        createdAt: dataSegura(d.createdAt),
        lastLoginAt: dataSegura(d.lastLoginAt)
      }];
    }
  },
  champRequests: {
    destino: "analistaRequests",
    campos: ["status", "createdAt", "reviewedAt", "reviewedBy"],
    mapa(id, d) {
      return [id, {
        portal: "analista", sourceUid: id,
        status: texto(d.status ?? "desconhecido", 50),
        createdAt: dataSegura(d.createdAt),
        reviewedAt: dataSegura(d.reviewedAt),
        reviewedBy: texto(d.reviewedBy, 150)
      }];
    }
  }
};

for (const colecao of ["pontoCorrido", "publicChampionships"]) {
  fontes[colecao] = {
    destino: "analistaChampionships",
    campos: ["teams", "equipes", "times", "ownerUid", "ownerId", "title",
      "name", "nome", "published", "status", "createdAt"],
    mapa(id, d) {
      const teams = equipesResumidas(d);
      return [colecao + "_" + id, {
        portal: "analista", sourceCollection: colecao, sourceId: id,
        ownerUid: texto(d.ownerUid ?? d.ownerId ?? id, 150),
        title: texto(d.title ?? d.name ?? d.nome, 200),
        published: d.published === true,
        status: texto(d.status, 50),
        teamCount: teams.length, teams, createdAt: dataSegura(d.createdAt)
      }];
    }
  };
}

function igual(a, b) {
  if (a instanceof Date && typeof b?.toDate === "function") return a.getTime() === b.toDate().getTime();
  if (typeof a?.isEqual === "function") return a.isEqual(b);
  return isDeepStrictEqual(a, b);
}

// Compara apenas os campos geridos aqui, preservando os demais e sem apagar registros.
async function sincronizar(origem, destino, { documentId, serverTime }) {
  let gravados = 0;
  const totais = {};
  const tamanho = 100;
  for (const [nome, fonte] of Object.entries(fontes)) {
    totais[nome] = 0;
    let ultimo;
    while (true) {
      let consulta = origem.collection(nome).select(...fonte.campos)
        .orderBy(documentId).limit(tamanho);
      if (ultimo) consulta = consulta.startAfter(ultimo);
      const { docs } = await consulta.get();
      if (docs.length === 0) break;

      const pagina = docs.map(doc => {
        const [id, dados] = fonte.mapa(doc.id, doc.data());
        return { ref: destino.collection(fonte.destino).doc(id), dados };
      });
      const anteriores = await destino.getAll(...pagina.map(item => item.ref),
        { fieldMask: Object.keys(pagina[0].dados) });
      const lote = destino.batch();
      let novas = 0;
      for (const [i, { ref, dados }] of pagina.entries()) {
        const atual = anteriores[i].data();
        if (atual && Object.keys(dados).every(k => igual(dados[k], atual[k]))) continue;
        lote.set(ref, { ...dados, syncedAt: serverTime() }, { merge: true });
        novas++;
      }
      if (novas) await lote.commit();
      gravados += novas;
      totais[nome] += docs.length;
      if (docs.length < tamanho) break;
      ultimo = docs[docs.length - 1];
    }
  }
  // A marca de conclusão só é gravada depois de todos os lotes.
  const resumo = {
    portal: "analista", status: "connected",
    usersCount: totais.users,
    requestsCount: totais.champRequests,
    championshipsCount: totais.pontoCorrido + totais.publicChampionships,
    lastSync: serverTime()
  };
  await destino.collection("settings").doc("analistaSync").set(resumo, { merge: true });
  return { totais, gravados };
}

async function executar() {
  if (process.argv[2] !== "--confirmar") {
    console.error("Sem confirmação. Sincronização cancelada antes de acessar o Firebase.");
    process.exitCode = 1;
    return;
  }
  const origem = credencial(process.env.FIREBASE_ANALISTA_ADMIN, "analista-ff");
  const destino = credencial(process.env.FIREBASE_CENTRAL_ADMIN, "central-adm-f9b27");
  const admin = require("firebase-admin");
  const banco = (dados, nome) => admin.initializeApp({
    credential: admin.credential.cert(dados), projectId: dados.project_id
  }, nome).firestore();

  const resultado = await sincronizar(banco(origem, "analista"), banco(destino, "central"), {
    documentId: admin.firestore.FieldPath.documentId(),
    serverTime: () => admin.firestore.FieldValue.serverTimestamp()
  });
  console.log("Sincronização concluída", resultado);
}

module.exports = { credencial, sincronizar };

if (require.main === module) {
  executar().catch(erro => {
    // Evita publicar documentos, identificadores ou fragmentos de credenciais nos logs.
    const codigo = Number.isInteger(erro.code) ? erro.code : "indisponível";
    console.error("Falha na sincronização. Confira projetos, permissões e cotas. Código", codigo);
    process.exitCode = 1;
  });
}
