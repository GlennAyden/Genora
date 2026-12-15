// Both readers use this vocabulary. Upsert is deliberately left without a
// single CRUD action until its runtime outcome is known.
const verbs=new Map([
 ...['findUnique','findUniqueOrThrow','findFirst','findFirstOrThrow','findMany','findOne','aggregate','count','groupBy','select'].map(k=>[k,'read']),
 ['insert','create'],['create','create'],['createMany','create'],['update','update'],['updateMany','update'],['delete','delete'],['deleteMany','delete']
])
export const queryAction=operation=>verbs.get(operation)
export const isQueryOperation=name=>name==='upsert'||verbs.has(name)
