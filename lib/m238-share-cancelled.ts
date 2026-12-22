export function shareWasCancelled(cause:unknown){
 const error=cause as {name?:unknown;message?:unknown}|null;
 if(error?.name==="AbortError")return true;
 const message=typeof cause==="string"?cause:typeof error?.message==="string"?error.message:"";
 return /abort due to cancellation of share|share (?:was )?cancel(?:led|ed)|user cancel(?:led|ed) (?:the )?share/i.test(message);
}
