import React, { useEffect, useMemo, useRef, useState } from 'react';
import { adminRequest } from '../utils/api';

type Op='+'|'−'|'×'|'÷';
type Problem={id:string;op:Op;a:number;b:number;problem:string;keywords:string[];difficulty:number};
const ops:Array<{value:Op;label:string}>=[{value:'+',label:'Suma'},{value:'−',label:'Resta'},{value:'×',label:'Multiplicación'},{value:'÷',label:'División'}];
const result=(item:Problem)=>item.op==='+'?item.a+item.b:item.op==='−'?item.a-item.b:item.op==='×'?item.a*item.b:item.a/item.b;
const action='min-h-10 rounded border border-cyan-400/40 bg-cyan-950/40 px-3 py-2 text-xs font-bold text-cyan-100 hover:border-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200 disabled:opacity-50';

export const ProblemSelectionPicker:React.FC<{open:boolean;selectedIds:string[];disabled:boolean;onChange:(ids:string[],items:Problem[])=>void;onClose:()=>void}>=({open,selectedIds,disabled,onChange,onClose})=>{
 const [items,setItems]=useState<Problem[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[search,setSearch]=useState(''),[filter,setFilter]=useState<Op|'all'>('all');
 const dialogRef=useRef<HTMLDivElement>(null),firstRef=useRef<HTMLInputElement>(null),onCloseRef=useRef(onClose);
 useEffect(()=>{onCloseRef.current=onClose;},[onClose]);
 useEffect(()=>{
  if(!open)return;
  let mounted=true;setLoading(true);setError('');setSearch('');setFilter('all');
  void adminRequest<{problems:Problem[]}>('/api/maestro/problems').then(reply=>{if(mounted)setItems(reply.problems||[]);}).catch(reason=>{if(mounted)setError(reason?.message||'No se pudo cargar el banco de problemas.');}).finally(()=>{if(mounted)setLoading(false);});
  firstRef.current?.focus();
  const onKeyDown=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();onCloseRef.current();return;}
   if(event.key!=='Tab'||!dialogRef.current)return;
   const controls=Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled])')).filter(element=>element.offsetParent!==null);
   if(!controls.length)return;const first=controls[0],last=controls[controls.length-1];
   if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  };
  window.addEventListener('keydown',onKeyDown);return()=>{mounted=false;window.removeEventListener('keydown',onKeyDown);};
 },[open]);
 const normalized=search.trim().toLocaleLowerCase('es-MX');
 const visible=useMemo(()=>items.filter(item=>(filter==='all'||item.op===filter)&&(!normalized||`${item.problem} ${item.keywords?.join(' ')||''} ${item.op} ${item.a} ${item.b}`.toLocaleLowerCase('es-MX').includes(normalized))),[items,filter,normalized]);
 if(!open)return null;
 const selected=new Set(selectedIds),knownIds=new Set(items.map(item=>item.id)),missing=selectedIds.filter(id=>!knownIds.has(id));
 const toggle=(item:Problem)=>{const next=selected.has(item.id)?selectedIds.filter(id=>id!==item.id):[...selectedIds,item.id];onChange(next,items);};
 const removeMissing=()=>onChange(selectedIds.filter(id=>knownIds.has(id)),items);
 return <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/85 p-3 backdrop-blur-sm" onMouseDown={event=>{if(event.target===event.currentTarget&&!disabled)onClose();}}>
  <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="problem-picker-title" className="flex max-h-[min(94dvh,900px)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-cyan-300/35 bg-[#0b1020] shadow-[0_0_42px_rgba(34,211,238,.15)]">
   <header className="flex shrink-0 items-start justify-between gap-3 border-b border-cyan-300/15 p-4 sm:p-5"><div className="min-w-0"><p className="text-[10px] font-black uppercase tracking-[.16em] text-cyan-300">Banco de problemas</p><h3 id="problem-picker-title" className="mt-1 text-lg font-extrabold text-white">Elige los problemas de esta prueba</h3><p className="mt-1 text-xs leading-relaxed text-slate-400">La selección se conserva al guardar el borrador. Al activar la prueba se fijará el contenido para todos los alumnos.</p></div><button type="button" className="grid h-10 w-10 shrink-0 place-items-center rounded border border-slate-600 text-lg text-slate-300 hover:border-cyan-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200" aria-label="Cerrar selector" onClick={onClose}>×</button></header>
   <div className="shrink-0 space-y-3 border-b border-white/10 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-emerald-200">{selectedIds.length} seleccionados · la cantidad de preguntas se calcula con esta selección</p><span className="text-xs text-slate-400">Máximo 40</span></div>
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"><div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por operación"><button type="button" aria-pressed={filter==='all'} className={`${action} ${filter==='all'?'border-cyan-200 bg-cyan-900/50':''}`} onClick={()=>setFilter('all')}>Todas</button>{ops.map(operation=><button key={operation.value} type="button" aria-pressed={filter===operation.value} className={`${action} ${filter===operation.value?'border-cyan-200 bg-cyan-900/50':''}`} onClick={()=>setFilter(operation.value)}>{operation.label}</button>)}</div><label className="block w-full text-xs text-slate-400 md:max-w-sm">Buscar enunciado o palabra clave<input ref={firstRef} type="search" className="mt-1 min-h-10 w-full rounded border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Ej. canicas, en total"/></label></div>
    {missing.length>0&&<div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-400/30 bg-amber-950/20 p-2 text-xs text-amber-100"><span>{missing.length} problema(s) ya no existen en el banco; la prueba no se podrá activar hasta quitarlos o volver a agregarlos.</span><button type="button" className={action} onClick={removeMissing}>Quitar los que faltan</button></div>}
    {error&&<p role="alert" className="rounded border border-rose-400/30 bg-rose-950/30 p-2 text-xs text-rose-200">{error}</p>}
   </div>
   <div className="min-h-0 flex-1 overflow-y-auto p-4" aria-busy={loading}>
    {loading?<p className="py-10 text-center text-sm text-slate-400">Cargando el banco…</p>:visible.length===0?<p className="py-10 text-center text-sm text-slate-400">No hay problemas que coincidan con la búsqueda.</p>:<div className="grid gap-2 sm:grid-cols-2">{visible.map(item=>{const checked=selected.has(item.id),opName=ops.find(op=>op.value===item.op)?.label||item.op;return <label key={item.id} className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-cyan-300 ${checked?'border-emerald-300/70 bg-emerald-950/25':'border-slate-700 bg-slate-900/60 hover:border-cyan-300/50'}`}><input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-emerald-400" checked={checked} onChange={()=>toggle(item)} disabled={disabled||(!checked&&selectedIds.length>=40)} aria-label={`${checked?'Quitar':'Seleccionar'}: ${opName}, ${item.problem}`}/><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center justify-between gap-1"><strong className="text-xs text-cyan-100">{opName} · Nivel {item.difficulty}</strong><span className="font-mono text-xs text-slate-300">{item.a} {item.op} {item.b} = {result(item)}</span></span><span className="mt-1 block break-words text-sm leading-relaxed text-slate-100">{item.problem}</span><span className="mt-1 block break-words text-[11px] text-slate-400">Clave: {item.keywords?.join(', ')||'—'}</span></span></label>;})}</div>}
   </div>
   <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/10 p-4"><p className="text-xs text-slate-400">Los alumnos recibirán los mismos enunciados seleccionados. Si los editas después, el contenido de esta prueba no cambiará.</p><button type="button" className={action} onClick={onClose}>Listo</button></footer>
  </section>
 </div>;
};
