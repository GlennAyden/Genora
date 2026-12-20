import React from 'react'
import {Button,useWorkspace} from './workspace-ui.jsx'
import {operationDiscovery} from './development-data.mjs'
import {developmentURL} from './development-route.mjs'

// Only an unambiguous source in the loaded snapshot can open a review.
// The source is validated again by Discovery on the destination page.
export function DiscoveryLink({record,kind}){
 const {model,data:workspace}=useWorkspace()
 if(!record?.id||record.ambiguous||record.identityIssue)return null
 const origin=operationDiscovery(model,{workspace,kind,id:record.id})
 const href=origin&&developmentURL('discovery',origin)
 if(!href)return null
 return <Button href={href} data-discovery-source={record.id}>Review in Discovery　↗</Button>
}
