const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { spawnSync } = require("node:child_process");

const read = file => readFileSync(join(__dirname, "..", file), "utf8");
const site = read("index.html");
const marker = "<!-- INTEGRAÇÃO ANALISTA PRO → CENTRAL ADM -->";

function validateSite(html) {
  const sections = html.split(marker);
  assert.equal(sections.length, 2, "A integração deve ter marcador único.");
  const tail = sections[1];
  const script = tail.match(/^\s*<script\b[^>]*>([\s\S]*?)<\/script>/i);
  assert.ok(script && script[1].includes("portalEvents"), "Integração ausente.");
  for (const name of ["live-player.js", "live-admin.js", "transmitir.html", "ap-sensi-lazy"]) {
    assert.ok(tail.includes(name), "Módulo perdido após a integração: " + name);
  }
  assert.match(tail, /<\/body>\s*<\/html>\s*$/i);
}

test("A integração preserva o HTML e os módulos seguintes", () => {
  validateSite(site);
  for (const file of ["live-player.js", "live-admin.js", "transmitir.html", "sensi.html"]) {
    assert.ok(read(file).trim().length);
  }
  assert.equal(site, read("index.html"));
});

test("O verificador detecta o corte do HTML e o marcador repetido", () => {
  const end = site.indexOf("</script>", site.indexOf(marker));
  assert.throws(() => validateSite(site.slice(0, end) + "</script></body></html>"), /Módulo perdido/);
  assert.throws(() => validateSite(site + marker), /marcador único/);
});

test("A verificação é somente leitura e a sincronização é manual", () => {
  const check = read(".github/workflows/corrigir-central.yml");
  const sync = read(".github/workflows/sincronizar-central.yml");
  assert.match(check, /contents: read/);
  assert.doesNotMatch(check, /git push|write_text|contents: write/);
  assert.doesNotMatch(sync, /schedule:|cron:|contents: write/);
  assert.match(sync, /github\.actor == github\.repository_owner/);
  assert.match(sync, /github\.ref == 'refs\/heads\/main'/);
});

test("Sem confirmação, o comando nem acessa o Firebase", () => {
  const result = spawnSync(process.execPath, [join(__dirname, "../scripts/sincronizar-central.cjs")],
    { encoding: "utf8", env: {} });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /confirmação/);
});

const { credencial, sincronizar } = require("../scripts/sincronizar-central.cjs");

test("Credenciais trocadas ou inválidas são rejeitadas sem expor valores", () => {
  const fake = JSON.stringify({ project_id: "demo-1", client_email: "test@example.invalid",
    private_key: "simulado", type: "service_account" });
  assert.equal(credencial(fake, "demo-1").project_id, "demo-1");
  assert.throws(() => credencial(fake, "demo-2"), /incompatível/);
  const run = spawnSync(process.execPath, [join(__dirname, "../scripts/sincronizar-central.cjs"), "--confirmar"],
    { encoding: "utf8", env: { FIREBASE_ANALISTA_ADMIN: "material-de-teste" } });
  assert.equal(run.status, 1);
  assert.doesNotMatch(run.stderr, /material-de-teste/);
});

// Simula apenas o contrato usado pela sincronização. Não carrega o Admin SDK.
function bancos() {
  const colecoes = {
    users: Array.from({ length: 101 }, (_, i) => ({ name: "Equipe " + i,
      email: "simulado@example.invalid", privado: "excluir" })),
    champRequests: [{ status: "pendente", privado: "excluir" }],
    publicChampionships: [{ published: true, ownerUid: "id1",
      teams: [{ name: "Equipe 1", points: 20, kills: 4, privado: "excluir" }] }],
    pontoCorrido: [{ equipes: ["Azul"] }]
  };
  const docs = new Map();
  const origem = {
    collection(nome) {
      let campos, inicio = 0, limite;
      return {
        select(...nomes) { campos = nomes; return this; },
        orderBy(campo) { assert.equal(campo, "id"); return this; },
        limit(n) { limite = n; return this; },
        startAfter(ultimo) { inicio = ultimo.pos + 1; return this; },
        async get() {
          assert.ok(!campos.includes("privado"));
          return { docs: colecoes[nome].slice(inicio, inicio + limite).map((item, i) => ({
            pos: inicio + i, id: "id" + (inicio + i),
            data: () => Object.fromEntries(campos.map(k => [k, item[k]]))
          })) };
        }
      };
    }
  };
  const destino = {
    collection(nome) {
      return { doc(id) {
        const path = nome + "/" + id;
        return { path, set(data, options) {
          assert.equal(options.merge, true);
          docs.set(path, { ...docs.get(path), ...data });
        } };
      } };
    },
    async getAll(...refs) {
      assert.ok(refs.pop().fieldMask.includes("portal"));
      return refs.map(ref => ({ data: () => docs.get(ref.path) }));
    },
    batch() {
      const pending = [];
      return {
        set(...args) { pending.push(args); },
        async commit() {
          assert.ok(pending.length && pending.length <= 100);
          for (const [ref, ...args] of pending) ref.set(...args);
        }
      };
    }
  };
  const sync = () => sincronizar(origem, destino, { documentId: "id", serverTime: () => "agora" });
  return { colecoes, docs, destino, sync };
}

test("Paginação e mapeamento preservam o contrato sem copiar campos privados", async () => {
  const { docs, sync } = bancos();
  assert.equal((await sync()).gravados, 104);
  assert.equal(docs.get("portalUsers/analista_id100").displayName, "Equipe 100");
  assert.equal(docs.get("analistaRequests/id0").status, "pendente");
  assert.equal(docs.get("analistaChampionships/publicChampionships_id0").teams[0].pontos, 20);
  assert.equal(docs.get("analistaChampionships/pontoCorrido_id0").teams[0].nome, "Azul");
  assert.equal(docs.get("settings/analistaSync").championshipsCount, 2);
  assert.doesNotMatch(JSON.stringify([...docs]), /excluir/);
});

test("Repetir não regrava documentos de negócio. Uma mudança gera só uma gravação", async () => {
  const { docs, colecoes, sync } = bancos();
  await sync();
  const id = "portalUsers/analista_id1";
  docs.get(id).local = "preservado";
  assert.equal((await sync()).gravados, 0);
  colecoes.users[1].name = "Alterado";
  assert.equal((await sync()).gravados, 1);
  assert.equal(docs.get(id).local, "preservado");
  assert.equal(docs.get(id).displayName, "Alterado");
});

test("Falha no destino não marca a sincronização como concluída", async () => {
  const { docs, destino, sync } = bancos();
  destino.getAll = async () => { throw new Error("indisponível"); };
  await assert.rejects(sync, /indisponível/);
  assert.equal(docs.has("settings/analistaSync"), false);
});
