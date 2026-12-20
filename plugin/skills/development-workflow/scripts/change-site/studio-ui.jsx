import React from 'react'

// Keep domain actions and data in the owning page. This component owns layout only.
export function DomainHeader({number,title,id,description,actions,children}){
 return <>
  <div className="pb-kicker">Domain {String(number).padStart(2,'0')}</div>
  <div className="pb-intro ui-domain">
   <div><h1 id={id}>{title}</h1>{description&&<p>{description}</p>}{children}</div>
   {actions&&<div className="ui-actions">{actions}</div>}
  </div>
 </>
}

// Reset may unmount both the button and the empty state in the same commit.
export function FilterReset({onClick,children,returnFocus,...props}){
 function reset(event){
  const scope=event.currentTarget.closest('dialog, #studio-content')
  onClick(event)
  if(!scope)return
  requestAnimationFrame(()=>{
   if(!scope.isConnected||scope.inert)return
   const input=returnFocus?.current||[...scope.querySelectorAll('input[type=search]:enabled')].find(node=>node.getClientRects().length)
   input?.focus({preventScroll:true})
  })
 }
 return <button type="button" {...props} onClick={reset}>{children}</button>
}

export function EmptyState({title,children,href,action,onReset,className}){
 return <div className={['ui-empty',className].filter(Boolean).join(' ')} role="status">
  <strong>{title}</strong>
  {children&&<p>{children}</p>}
  {href&&<a href={href}>{action} →</a>}
  {onReset&&<FilterReset onClick={onReset}>Clear filters</FilterReset>}
 </div>
}

export function SearchField({label,placeholder,value,onChange,inputRef}){
 return <label className="ps-search">
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
   <circle cx="8" cy="8" r="6"/><path d="m13 13 5 5"/>
  </svg>
  <input ref={inputRef} type="search" aria-label={label} placeholder={placeholder} value={value} onChange={onChange}/>
 </label>
}

// Missing bookmarks retain the owning page's scope and a usable escape route.
export function RouteNotice({children,href,action,className,onDismiss}){
 return <div role="status" className={className||'tool-focus'} style={{overflowWrap:'anywhere'}}>
  <span>{children}</span> <a href={href}>{action}</a>
  {onDismiss&&<button onClick={onDismiss}>Dismiss</button>}
 </div>
}
