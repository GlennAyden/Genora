import React from 'react'
export function Block({block}){
 if(block.type==='table'){
  const [head,...rows]=block.rows
  if(!head)return null
  return <div className="pb-table"><table><thead><tr>{head.map((v,i)=><th key={i} scope="col">{v}</th>)}</tr></thead>
   <tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=>j===0?<th key={j} scope="row">{cell}</th>:<td key={j}>{cell}</td>)}</tr>)}</tbody>
  </table></div>
 }
 if(block.items){
  const List=block.type
  return <List start={List==='ol'?block.start:undefined}>{block.items.map((line,i)=><li key={i}>{line}</li>)}</List>
 }
 return block.type==='heading'?<h3>{block.text}</h3>:<p>{block.text}</p>
}
