import {createHash} from 'node:crypto'
export const keyOf=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,20)
export const sourceKey=path=>'SRC-'+keyOf(path)
