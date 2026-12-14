import React from 'react'
const paths={
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6',
 favorite:'M12 3l2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3-4.6-4.5 6.3-.9Z',
 trace:'M9 3h6v5H9zM12 8v4M5 16v-4h14v4M2 16h6v5H2zM15 16h6v5h-6z',
 branch:'M4 19h4a4 4 0 0 0 4-4V9a4 4 0 0 1 4-4h5m-4-4 4 4-4 4M12 15a4 4 0 0 0 4 4h5m-4-4 4 4-4 4',
 book:'M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
 check:'M9 5H5v16h14V5h-4 M9 3h6v4H9z M8 14l3 3 5-6',
 arrow:'M5 12h14 M13 6l6 6-6 6',
 open:'M14 4h6v6 M20 4L10 14 M10 5H4v15h15v-6',
 copy:'M9 9h12v12H9z M15 6V3H3v12h3',
 terminal:'M4 5l7 7-7 7 M13 19h7',
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'
}
export function Icon({name}){
 return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}
