/** Small plain-text link format. No HTML is interpreted. */
export type NewsLinkPart = { text: string; href?: string; external?: boolean };
export type NewsLink = { href: string; external: boolean };

export function validateNewsLink(raw: string): NewsLink | null {
  const value = raw.trim();
  if (!value || /[\s\u0000-\u001f\u007f\\<>]/u.test(value)) return null;
  if (value.startsWith('/') && !value.startsWith('//')) return {href:value,external:false};
  if (!/^https?:\/\//i.test(value)) return null;
  try {
    const url = new URL(value);
    if (!url.hostname || url.username || url.password || !['http:','https:'].includes(url.protocol)) return null;
    if (url.origin === 'https://fc-edinet.vercel.app') return {href: url.pathname+url.search+url.hash, external:false};
    return {href:url.href,external:true};
  } catch { return null; }
}

// Destinations may contain escaped parentheses (%28 / %29); labels may not contain brackets.
export const namedNewsLinkPattern = /\[([^\[\]\r\n]+)\]\(([^\s()]+)\)/g;
const allNewsLinks = /\[([^\[\]\r\n]+)\]\(([^\s()]+)\)|(https?:\/\/[^\s<>"\[\]]+)/gi;

function trimUrlTail(raw: string) {
  let body=raw.replace(/[.,;:!?…]+$/u,'');
  while (body.endsWith(')') && (body.match(/\)/g)?.length??0)>(body.match(/\(/g)?.length??0)) body=body.slice(0,-1);
  return body;
}

export function parseNewsLinks(text: string): NewsLinkPart[] {
  const parts:NewsLinkPart[]=[];
  let cursor=0;
  for(const match of text.matchAll(allNewsLinks)) {
    const index=match.index!;
    if(index>cursor) parts.push({text:text.slice(cursor,index)});
    const raw=match[2]??trimUrlTail(match[3]);
    const link=validateNewsLink(raw);
    if(link) {
      parts.push({text:match[1]??raw,...link});
      if(!match[1] && raw.length<match[0].length) parts.push({text:match[0].slice(raw.length)});
    } else parts.push({text:match[0]});
    cursor=index+match[0].length;
  }
  if(cursor<text.length) parts.push({text:text.slice(cursor)});
  return parts;
}

export function formatNewsLink(label:string, href:string): string | null {
  const clean=label.trim();
  if(!clean || /[\[\]\r\n]/u.test(clean) || !validateNewsLink(href)) return null;
  return `[${clean}](${href.trim().replace(/\(/g,'%28').replace(/\)/g,'%29')})`;
}

export function findSelectedNewsLink(value:string,start:number,end:number) {
  for(const match of value.matchAll(namedNewsLinkPattern)) {
    const left=match.index!,right=left+match[0].length;
    if(start>=left && end<=right && (start<right || start===left)) return {start:left,end:right,label:match[1],href:match[2]};
  }
  return null;
}

export function namedLinkDestinations(text:string):string[] {
  return Array.from(text.matchAll(namedNewsLinkPattern),m=>m[2]).sort();
}

/** Existing prose such as "aici: https://…" can become a named link in one click. */
export function adjacentNewsLink(value:string,start:number,end:number) {
  const label=value.slice(start,end).trim();
  if(!label || /[\[\]\r\n]/u.test(label)) return null;
  const match=value.slice(end).match(/^([ \t]*:[ \t]*)(https?:\/\/[^\s<>"\[\]]+)/i);
  if(!match)return null;
  const href=trimUrlTail(match[2]);
  if(!validateNewsLink(href)) return null;
  return {start,end:end+match[1].length+href.length,label,href};
}
