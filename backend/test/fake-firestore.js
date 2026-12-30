// AI-Pilot [AAP-831]: minimal in-memory stand-in for the Firestore reads buildMetrics uses; records any write call
function snap(id, data) {
  return { id, exists: data !== undefined, data: () => (data === undefined ? undefined : { ...data }), get: (k) => data && data[k] };
}

function fakeFirestore(seed = {}) {
  const store = new Map(Object.entries(seed).map(([c, docs]) => [c, new Map(Object.entries(docs))]));
  const writes = [];
  const col = (name) => store.get(name) || new Map();
  const write = (op) => () => writes.push(op);
  function query(name, filters) {
    const run = () => [...col(name)].filter(([, d]) => filters.every(([f, op, v]) => (op === '==' ? d[f] === v : op === '>=' ? d[f] >= v : d[f] <= v)));
    return {
      where: (f, op, v) => query(name, [...filters, [f, op, v]]),
      select: (...fields) => ({ get: async () => ({ docs: run().map(([id, d]) => snap(id, Object.fromEntries(fields.map((k) => [k, d[k]])))) }) }),
      count: () => ({ get: async () => ({ data: () => ({ count: run().length }) }) }),
      get: async () => ({ docs: run().map(([id, d]) => snap(id, d)) }),
    };
  }
  const db = {
    writes,
    collection: (name) => ({
      ...query(name, []),
      doc: (id) => ({ _col: name, id, set: write('set'), update: write('update'), delete: write('delete'), create: write('create') }),
      add: write('add'),
    }),
    getAll: async (...refs) => refs.map((r) => snap(r.id, col(r._col).get(r.id))),
    runTransaction: write('runTransaction'),
  };
  return db;
}

module.exports = { fakeFirestore };
