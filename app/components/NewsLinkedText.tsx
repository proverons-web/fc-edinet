import { parseNewsLinks } from "@/lib/news-links";

export default function NewsLinkedText({text}: {text:string}) {
  return <>{parseNewsLinks(text).map((part,index)=>part.href
    ? <a key={index} className="newsTextLink" href={part.href} target={part.external?"_blank":undefined} rel={part.external?"noopener noreferrer":undefined}>{part.text}</a>
    : <span key={index}>{part.text}</span>)}</>;
}
