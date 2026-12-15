import { useEffect, useState } from 'react';
export function useLoad<T>(loader: (signal: AbortSignal) => Promise<T>) {
  const [data,setData] = useState<T | null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [version,setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);setError('');setData(null);
    async function load(){try{const result=await loader(controller.signal);if(!controller.signal.aborted)setData(result);}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Error inesperado');}finally{if(!controller.signal.aborted)setLoading(false);}}
    void load();return ()=>controller.abort();
  },[loader,version]);
  return {data,loading,error,reload:()=>setVersion(v=>v+1)};
}
