export async function localRequest(token,payload,describe=x=>x){
 const response=await fetch('/_gw/selection',{
  method:'POST',mode:'same-origin',redirect:'error',cache:'no-store',
  headers:{'Content-Type':'application/json','X-Genora-Selection':token},
  body:JSON.stringify(payload)
 })
 const data=await response.json().catch(()=>null)
 if(!response.ok||!data||data.error)throw Error(describe(data?.error))
 return data
}

