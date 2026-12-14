// Keep stdout machine-readable. Route suggestions to the human-facing stream.
export const briefQuestion='Who needs this, what problem do they face, what outcome matters, and what is in scope?'
export function nextSteps(root){
 return [
  'Start in product.md. '+briefQuestion,
  'Preview the source in Overview → Product:',
  'node open.mjs "'+root+'" --read-only --port 0',
  'For structured feature examples see Studio Content → references/Examples.md.'
 ].join('\n')
}
