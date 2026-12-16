const fs = require("fs"),
  vm = require("vm"),
  assert = require("assert/strict"),
  { webcrypto: crypto } = require("crypto");
const moduleText = fs
  .readFileSync("transmitir.html", "utf8")
  .split('<script type="module">')[1]
  .split("</script>")[0]
  .replace(/^import .*$/m, "");
const test = require("node:test");
const uid = "A1234567890123456",
  camp = "pc-" + uid;
function stamp() {
  const now = Date.now();
  return {
    toMillis: () => now,
    isEqual(other) {
      return this === other;
    },
  };
}
test("Emissão requer quadros e autorização atual e respeita troca de sessão", async () => {
  let state,
    stopped = 0,
    frame,
    track = {
      readyState: "live",
      enabled: true,
      muted: false,
      stop() {
        stopped++;
      },
      getSettings: () => ({ height: 720 }),
    };
  const ref = {
    get: async () => ({ data: () => state }),
    onSnapshot: () => () => {},
    collection: () => ref,
    where(field, operator, start) {
      assert.equal(field, "criadoEm");
      assert.equal(operator, ">=");
      assert.ok(start.isEqual(state.inicio));
      return ref;
    },
    delete: async () => {},
    set: async () => {},
  };
  let approval = { status: "aprovado", aceiteEm: stamp() },
    approveWatch;
  const permission = {
    onSnapshot: (o, f) => {
      approveWatch = f;
      return () => {};
    },
  };
  const senderDb = {
    collection: (k) => ({
      limit: () => ({
        get: async () => {
          throw Error();
        },
      }),
      doc: () => (k === "liveTransmissores" ? permission : ref),
      add: async () => {},
    }),
    runTransaction: (f) =>
      f({
        get: async (r) => ({
          data: () => (r === permission ? approval : state),
        }),
        update: (r, a) => Object.assign(state, a),
        set: (r, a) => (state = a),
      }),
  };
  const elements = {
    prev: { requestVideoFrameCallback: (f) => (frame = f) },
    camp: { value: "0" },
    titulo: { value: "mock" },
  };
  const c = {
    crypto,
    navigator: {
      onLine: true,
      userAgent: "PC",
      mediaDevices: {
        getDisplayMedia: async () => ({
          getVideoTracks: () => [track],
          getTracks: () => [track],
          getAudioTracks: () => [],
        }),
      },
    },
    document: {
      getElementById: (k) => (elements[k] ??= {}),
      querySelectorAll: () => [],
    },
    window: {},
    location: { search: "" },
    URLSearchParams,
    addEventListener() {},
    setInterval() {},
    clearTimeout() {},
    setTimeout: (f, t) => {
      if (t === 100) f();
    },
    clearInterval() {},
    performance,
    firebase: {
      auth: () => ({ currentUser: { uid }, onAuthStateChanged() {} }),
      firestore: Object.assign(() => senderDb, {
        FieldValue: { serverTimestamp: () => stamp() },
      }),
    },
  };
  vm.runInNewContext(
    moduleText +
      '\n autorizado=auth.currentUser.uid; campIds=["' +
      camp +
      '"]; medeTelaHz=async()=>60; medeUpload=async()=>30; window.get=()=>sessao;',
    c,
  );
  await c.comeca();
  assert.equal(state, undefined);
  assert.equal(stopped, 1);
  c.medeUpload = async () => {
    frame();
    return 30;
  };
  approval.status = "suspenso";
  await c.comeca();
  assert.equal(state, undefined);
  approval.status = "aprovado";
  await c.comeca();
  assert.equal(state?.status, "live");
  assert.deepEqual(Object.keys(state).sort(), [
    "campeonatoId",
    "inicio",
    "status",
    "titulo",
  ]);
  assert.equal(state.campeonatoId, camp);
  state.inicio = stamp();
  await c.encerra("parou");
  assert.equal(state.status, "live");
  state = null;
  await c.comeca();
  assert.equal(state.status, "live");
  track.onended();
  await new Promise(setImmediate);
  assert.equal(state.status, "off");
  state = null;
  await c.comeca();
  c.window.get().quadro = Date.now() - 16000;
  await c.relogio();
  assert.equal(state.status, "off");
  state = null;
  await c.comeca();
  assert.equal(state.status, "live");
  await c.confere({ uid });
  approveWatch({
    exists: true,
    metadata: {},
    data: () => ({ status: "banido" }),
  });
  await new Promise(setImmediate);
  assert.equal(state.status, "off");
});
