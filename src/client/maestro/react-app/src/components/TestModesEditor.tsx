import React from 'react';
import { MathTestConfigurator } from './MathTestConfigurator';
import { ProblemSelectionPicker } from './ProblemSelectionPicker';

const modes = [
  { id: 'individual', title: 'Modo Cálculo Mental', detail: 'Práctica con operaciones, cantidades, rangos y la forma de respuesta que configures.' },
  { id: 'operations', title: 'Modo Operaciones', detail: 'Ejercicios de cálculo vertical, configurados por operación.' },
  { id: 'problems', title: 'Modo Problemas', detail: 'Situaciones escritas para identificar palabras u operaciones y resolver.' },
] as const;
const operations = [['+', 'Suma'], ['−', 'Resta'], ['×', 'Multiplicación'], ['÷', 'División']] as const;
const control = 'min-h-10 rounded border border-cyan-400/40 bg-[#080615] px-3 py-2 text-sm text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300';

const ModeQuestionTiming: React.FC<{ mode: 'individual'|'operations'|'problems'|'number-writing'|'number-reading'; title: string; draft: any; setDraft: React.Dispatch<React.SetStateAction<any>>; disabled: boolean }> = ({ mode, title, draft, setDraft, disabled }) => {
  const legacySeconds = Number(draft.questionTimeSeconds || draft.timePerQuestion) || 30;
  const stored = draft.modeTiming?.[mode];
  const timing = stored || { type: draft.enableTimePerQuestion === false ? 'none' : 'question', questionSeconds: legacySeconds, modeSeconds: 600 };
  const timingType = timing.type || (timing.enabled === false ? 'none' : 'question');
  const update = (patch: Record<string, unknown>) => setDraft((old: any) => ({ ...old, modeTiming: { ...(old.modeTiming || {}), [mode]: { ...(old.modeTiming?.[mode] || timing), ...patch } } }));
  return <div className="mt-3 rounded-lg border border-cyan-400/20 bg-cyan-950/10 p-3" data-mode-timing={mode}>
    <div><h5 className="text-xs font-bold text-cyan-100">Tiempo de {title}</h5><p className="mt-1 text-[11px] text-slate-400">El reloj se aplica solo mientras se responde este modo.</p></div>
    <div role="group" aria-label={`Tipo de tiempo para ${title}`} className="mt-2 grid gap-2 sm:grid-cols-3">
      {([['question','Tiempo por pregunta'],['mode','Tiempo global del modo'],['none','Sin tiempo']] as const).map(([value,label])=><button key={value} type="button" aria-pressed={timingType===value} data-mode-timing-type={value} disabled={disabled} onClick={()=>update({type:value,enabled:value!=='none'})} className={`min-h-10 rounded border px-3 py-2 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${timingType===value?'border-emerald-300 bg-emerald-950/40 text-emerald-100':'border-white/10 bg-white/[.03] text-slate-300 hover:border-cyan-300/50'}`}>{label}</button>)}
    </div>
    {timingType==='question' && <label className="mt-2 block max-w-xs text-xs">Segundos por pregunta<input className={`${control} mt-1 block w-full`} type="number" min="1" max="3600" step="1" value={Number(timing.questionSeconds)||Number(timing.seconds)||legacySeconds} disabled={disabled} onChange={event => update({ questionSeconds: Number(event.target.value) })}/></label>}
    {timingType==='mode' && <label className="mt-2 block max-w-xs text-xs">Minutos para todo el modo<input className={`${control} mt-1 block w-full`} type="number" min="1" max="1440" step="1" value={Math.max(1,Math.ceil((Number(timing.modeSeconds)||Number(timing.seconds)||600)/60))} disabled={disabled} onChange={event => update({ modeSeconds: Number(event.target.value)*60 })}/></label>}
  </div>;
};

const NumberSenseSettings: React.FC<{ draft:any; setDraft:React.Dispatch<React.SetStateAction<any>>; disabled:boolean }> = ({ draft, setDraft, disabled }) => {
  const config = draft.numberSenseConfig || { activities: [], digitQuantities: {} };
  const activities: string[] = Array.isArray(config.activities) ? config.activities : [];
  const digitQuantities = config.digitQuantities || {};
  const toggle = (activity:'number-writing'|'number-reading') => setDraft((old:any) => {
    const current=old.numberSenseConfig||{activities:[],digitQuantities:{}};
    const enabled=(current.activities||[]).includes(activity);
    const nextActivities=enabled?current.activities.filter((item:string)=>item!==activity):[...(current.activities||[]),activity];
    const quantities={...(current.digitQuantities||{})};
    if(!enabled&&!Object.values(quantities[activity]||{}).some((count:any)=>Number(count)>0))quantities[activity]={...(quantities[activity]||{}),'1':5};
    return {...old,numberSenseConfig:{...current,activities:nextActivities,digitQuantities:quantities}};
  });
  const setCount=(activity:'number-writing'|'number-reading',level:number,value:number)=>setDraft((old:any)=>{
    const current=old.numberSenseConfig||{activities:[],digitQuantities:{}};
    return {...old,numberSenseConfig:{...current,digitQuantities:{...(current.digitQuantities||{}),[activity]:{...((current.digitQuantities||{})[activity]||{}),[String(level)]:value}}}};
  });
  const setUseVoice=(useVoice:boolean)=>setDraft((old:any)=>{const current=old.numberSenseConfig||{activities:[],digitQuantities:{}};return {...old,numberSenseConfig:{...current,useVoice}};});
  const cards=[['number-writing','Escritura de números','Se muestra el número con palabras y el alumno lo escribe con cifras.'],['number-reading','Lectura de números','Se muestran las cifras y el alumno escribe el número con palabras.']] as const;
  return <fieldset disabled={disabled} className="mt-4 border-t border-cyan-400/15 pt-4" data-number-sense-config>
    <legend className="text-sm font-semibold text-cyan-100">Sentido numérico</legend>
    <p className="mb-3 mt-1 text-xs leading-relaxed text-slate-400">Agrega ejercicios de conversión al bloque de Cálculo Mental. Puedes combinarlos con las operaciones aritméticas.</p>
    <p className="mb-3 text-[11px] leading-relaxed text-slate-500">Al activar una actividad nueva se precargan cinco preguntas de 1 cifra; puedes cambiar el total y distribuirlas por nivel.</p>
    <div className="grid gap-2 sm:grid-cols-2">{cards.map(([activity,title,description])=>{const active=activities.includes(activity);return <button key={activity} type="button" data-number-sense-activity={activity} aria-pressed={active} onClick={()=>toggle(activity)} className={`min-h-16 rounded-lg border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${active?'border-emerald-300 bg-emerald-950/35 text-emerald-100':'border-white/10 bg-white/[.03] text-slate-300 hover:border-cyan-300/50'}`}><span className="flex items-center justify-between gap-2"><strong className="text-xs">{title}</strong><span aria-hidden="true" className="text-[10px] font-bold">{active?'INCLUIDA':'INCLUIR'}</span></span><span className="mt-1 block text-[11px] leading-relaxed text-slate-400">{description}</span></button>;})}</div>
    <label className={`mb-3 flex min-h-11 items-center gap-3 rounded-lg border border-cyan-400/25 bg-cyan-950/15 px-3 py-2 text-sm text-slate-100 focus-within:outline focus-within:outline-2 focus-within:outline-cyan-300 ${activities.length ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'}`} data-number-sense-voice-control>
      <input type="checkbox" data-number-sense-use-voice checked={config.useVoice===true} disabled={disabled||activities.length===0} onChange={event=>setUseVoice(event.target.checked)} className="h-5 w-5 accent-cyan-400"/>
      <span><strong>Usar voz</strong><span className="mt-0.5 block text-xs leading-relaxed text-slate-400">{activities.length?'Dicta la cantidad en las actividades activas. La respuesta sigue siendo escrita. No requiere micr&#243;fono.':config.useVoice?'Se conserva activada, pero no se aplica hasta seleccionar Escritura o Lectura.':'Activa Escritura o Lectura para habilitar el dictado.'}</span></span>
    </label>
    {(['number-writing','number-reading'] as const).filter(activity=>activities.includes(activity)).map(activity=>{
      const title=activity==='number-writing'?'Escritura de números':'Lectura de números';const counts=digitQuantities[activity]||{};const total=Array.from({length:6},(_,index)=>Number(counts[String(index+1)])||0).reduce((sum,value)=>sum+value,0);
      return <section key={activity} className="mt-3 rounded-lg border border-cyan-400/20 bg-cyan-950/10 p-3" data-number-sense-activity-config={activity}>
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h5 className="text-xs font-bold text-cyan-100">{title}</h5><span className="text-xs text-slate-300" data-number-sense-total={activity}>Total: {total} preguntas</span></div>
        <p className="mt-1 text-[11px] text-slate-400">Indica cuántas preguntas usar de cada nivel; cada nivel genera números con esa cantidad exacta de cifras.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{Array.from({length:6},(_,index)=>index+1).map(level=><label key={level} className="rounded border border-white/10 bg-black/10 p-2 text-xs">Nivel {level}<input className="mt-1 block min-h-10 w-full rounded border border-cyan-400/40 bg-[#080615] px-2 py-2 text-sm text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300" data-number-sense-level-count={activity} data-level={level} type="number" min="0" max="250" step="1" inputMode="numeric" value={counts[String(level)]??0} onChange={event=>setCount(activity,level,event.target.value===''?0:Number(event.target.value))} aria-label={`${title}, cantidad de preguntas de nivel ${level}`}/><span className="mt-1 block text-[10px] text-slate-500">{level} cifra{level===1?'':'s'}</span></label>)}</div>
        <details data-number-sense-timing={activity} className="mt-3 rounded border border-white/10 p-2">
          <summary className="cursor-pointer text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">Avanzado: tiempo de esta actividad</summary>
          <p className="mt-1 text-[11px] text-slate-400">Escritura y Lectura pueden usar tiempos distintos al resto de C&#225;lculo Mental.</p>
          <ModeQuestionTiming mode={activity} title={title} draft={draft} setDraft={setDraft} disabled={disabled}/>
        </details>
      </section>;
    })}
  </fieldset>;
};

export const TestModesEditor: React.FC<{ draft: any; setDraft: React.Dispatch<React.SetStateAction<any>>; disabled: boolean }> = ({ draft, setDraft, disabled }) => {
  const selected: string[] = Array.isArray(draft.modes) ? draft.modes : ['individual'];
  const problem = draft.problemConfig || { kind: 'complete', selectionMode:'automatic', count: 5, automaticCount:5, problemIds:[], answerMode: 'options', wrongOperationBehavior: 'continue', operations: ['+', '−', '×', '÷'] };
  const [problemPickerOpen,setProblemPickerOpen]=React.useState(false);
  const setOperationsDraft: React.Dispatch<React.SetStateAction<any>> = update => setDraft((old: any) => {
    const current = old.operationsModeConfig || { enabledOperations: [], opsConfig: {}, operationOrder: [], order: 'random', repeat: false, answerMode: 'write' };
    return { ...old, operationsModeConfig: typeof update === 'function' ? update(current) : update };
  });
  const patchProblem = (patch: Record<string, unknown>) => setDraft((old: any) => ({ ...old, problemConfig: { ...(old.problemConfig||problem), ...patch } }));
  const toggleMode = (id: string) => setDraft((old: any) => {
    const current: string[] = Array.isArray(old.modes) ? old.modes : ['individual'];
    return { ...old, modes: current.includes(id) ? current.filter(mode => mode !== id) : [...current, id] };
  });
  const toggleProblemOperation = (operation: string) => patchProblem({ operations: problem.operations.includes(operation) ? problem.operations.filter((value: string) => value !== operation) : [...problem.operations, operation] });
  const selectionMode=problem.selectionMode||'automatic',problemIds:Array<string>=Array.isArray(problem.problemIds)?problem.problemIds:[];
  const setProblemSelectionMode=(value:'automatic'|'selected')=>patchProblem({selectionMode:value,...(value==='selected'?{automaticCount:problem.automaticCount||problem.count,count:problemIds.length}:{count:problem.automaticCount||problem.count||5})});
  const updateProblemIds=(ids:string[],items:Array<{id:string;op:string}>)=>patchProblem({problemIds:ids,count:ids.length,operations:[...new Set(items.filter(item=>ids.includes(item.id)).map(item=>item.op))]});

  return <div className="space-y-4">
    <fieldset disabled={disabled}>
      <legend className="text-sm font-semibold">Modos que incluirá la prueba</legend>
      <p className="mb-3 mt-1 text-xs text-slate-400">Puedes combinar los modos. Se presentarán en el orden Cálculo Mental, Operaciones y Problemas; el límite de preguntas cuenta el total combinado.</p>
      <div className="grid gap-2 md:grid-cols-3">
        {modes.map(mode => {
          const active = selected.includes(mode.id);
          return <button key={mode.id} type="button" aria-pressed={active} data-test-mode={mode.id} onClick={() => toggleMode(mode.id)} className={`min-h-24 rounded-lg border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 ${active ? 'border-cyan-300 bg-cyan-950/50 text-cyan-50 shadow-[0_0_12px_rgba(34,211,238,.12)]' : 'border-white/10 bg-white/[.02] text-slate-300 hover:border-cyan-300/50'}`}>
            <span className="flex items-center justify-between gap-2"><strong>{mode.title}</strong><span aria-hidden="true" className="text-xs font-bold">{active ? 'INCLUIDO' : '＋'}</span></span>
            <span className="mt-2 block text-xs leading-relaxed text-slate-400">{mode.detail}</span>
          </button>;
        })}
      </div>
    </fieldset>
    {selected.includes('individual') && <section data-test-mode-config="individual" className="rounded-lg border border-purple-400/20 p-3"><h4 className="mb-3 text-sm font-semibold">Modo Cálculo Mental</h4><MathTestConfigurator draft={draft} setDraft={setDraft} disabled={disabled} /><ModeQuestionTiming mode="individual" title={'C\u00e1lculo Mental'} draft={draft} setDraft={setDraft} disabled={disabled}/><NumberSenseSettings draft={draft} setDraft={setDraft} disabled={disabled}/></section>}
    {selected.includes('operations') && <section data-test-mode-config="operations" className="rounded-lg border border-purple-400/20 p-3"><h4 className="mb-1 text-sm font-semibold">Modo Operaciones</h4><p className="mb-3 text-xs text-slate-400">El alumno resolverá cada ejercicio en el formato vertical del juego. La respuesta es escrita.</p><MathTestConfigurator draft={draft.operationsModeConfig || { enabledOperations: [], opsConfig: {}, operationOrder: [], order: 'random', repeat: false, answerMode: 'write' }} setDraft={setOperationsDraft} disabled={disabled} scope="operations" /><ModeQuestionTiming mode="operations" title="Operaciones" draft={draft} setDraft={setDraft} disabled={disabled}/></section>}
    {selected.includes('problems') && <section data-test-mode-config="problems" className="space-y-3 rounded-lg border border-purple-400/20 p-3">
      <div><h4 className="text-sm font-semibold">Modo Problemas</h4><p className="mt-1 text-xs text-slate-400">Elige enunciados concretos del banco o deja que el juego los seleccione automáticamente.</p></div>
      <fieldset disabled={disabled}><legend className="mb-2 text-xs font-semibold text-slate-300">¿Quién elige los problemas?</legend><div className="grid gap-2 sm:grid-cols-2">{([['automatic','Selección automática','El juego sortea problemas según la cantidad y las operaciones permitidas.'],['selected','Elegir problemas del banco','Seleccionas los enunciados exactos que resolverán los alumnos.']] as const).map(([value,title,description])=><button key={value} type="button" aria-pressed={selectionMode===value} data-problem-selection={value} onClick={()=>setProblemSelectionMode(value)} className={`min-h-16 rounded border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${selectionMode===value?'border-emerald-300 bg-emerald-950/35 text-emerald-100':'border-white/10 bg-white/[.03] text-slate-300 hover:border-cyan-300/50'}`}><strong className="block text-xs">{title}</strong><span className="mt-1 block text-[11px] leading-relaxed text-slate-400">{description}</span></button>)}</div></fieldset>
      <fieldset disabled={disabled}><legend className="mb-2 text-xs font-semibold text-slate-300">Modalidad</legend><div className="grid gap-2 sm:grid-cols-3">
        {([['keywords', 'Palabras clave', 'Identificar pistas en el enunciado.'], ['operation', 'Operaciones', 'Elegir qué operación resuelve la situación.'], ['complete', 'Completa', 'Elegir la operación y resolver paso a paso.']] as const).map(([value, title, description]) => <button key={value} type="button" aria-pressed={problem.kind === value} data-problem-kind={value} onClick={() => patchProblem({ kind: value })} className={`min-h-16 rounded border px-3 py-2 text-left text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${problem.kind === value ? 'border-emerald-300 bg-emerald-950/40 text-emerald-100' : 'border-white/10 bg-white/[.03] text-slate-300 hover:border-cyan-300/50'}`}><strong className="block">{title}</strong><span className="mt-1 block text-slate-400">{description}</span></button>)}
      </div></fieldset>
      {problem.kind==='complete'&&<fieldset disabled={disabled} data-complete-wrong-operation><legend className="mb-2 text-xs font-semibold text-slate-300">Si el alumno elige una operación incorrecta</legend><div className="grid gap-2 sm:grid-cols-2">{([['continue','Continuar y resolver','Se muestra la operación correcta para que termine el procedimiento. El problema queda marcado incorrecto.'],['skip','Saltar al siguiente problema','Se registra el error y se pasa al siguiente problema sin mostrar el procedimiento vertical.']] as const).map(([value,title,description])=><button key={value} type="button" aria-pressed={(problem.wrongOperationBehavior||'continue')===value} data-complete-wrong-operation-behavior={value} onClick={()=>patchProblem({wrongOperationBehavior:value})} className={`min-h-16 rounded border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${((problem.wrongOperationBehavior||'continue')===value)?'border-emerald-300 bg-emerald-950/35 text-emerald-100':'border-white/10 bg-white/[.03] text-slate-300 hover:border-cyan-300/50'}`}><strong className="block text-xs">{title}</strong><span className="mt-1 block text-[11px] leading-relaxed text-slate-400">{description}</span></button>)}</div></fieldset>}
      {selectionMode==='automatic'?<><label className="block text-xs">Cantidad de problemas<input className={`${control} mt-1 block w-full max-w-xs`} type="number" min="1" max="40" value={problem.count} onChange={event => patchProblem({ count: Number(event.target.value),automaticCount:Number(event.target.value) })} /></label>
      <fieldset disabled={disabled}><legend className="mb-2 text-xs font-semibold text-slate-300">Operaciones incluidas</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{operations.map(([value, title]) => { const active = problem.operations.includes(value); return <button key={value} type="button" aria-pressed={active} data-problem-operation={value} onClick={() => toggleProblemOperation(value)} className={`min-h-10 rounded border px-2 py-2 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${active ? 'border-cyan-300 bg-cyan-950/40 text-cyan-100' : 'border-white/10 bg-white/[.03] text-slate-400'}`}>{title}</button>; })}</div></fieldset></>:<div className="rounded-lg border border-cyan-400/20 bg-cyan-950/10 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-bold text-cyan-100">{problemIds.length} problemas elegidos</p><p className="mt-1 text-xs text-slate-400">Operaciones: {[...new Set((problem.operations||[]).map((op:string)=>operations.find(([value])=>value===op)?.[1]).filter(Boolean))].join(', ')||'se determinan al seleccionar'}</p></div><button type="button" data-problem-picker-open className={control} onClick={()=>setProblemPickerOpen(true)} disabled={disabled}>{problemIds.length?'Revisar selección':'Elegir problemas'}</button></div>{problemIds.length===0&&<p role="alert" className="mt-2 text-xs text-amber-100">Elige al menos un problema. Puedes guardar el borrador incompleto y volver después de agregar enunciados al banco.</p>}</div>}
      {problem.kind !== 'complete' && <fieldset disabled={disabled}><legend className="mb-2 text-xs font-semibold text-slate-300">Forma de respuesta</legend><div className="grid grid-cols-2 gap-2">{([['options', problem.kind === 'keywords' ? 'Seleccionar en el problema' : 'Opciones'], ['write', 'Escrita']] as const).map(([value, title]) => <button key={value} type="button" aria-pressed={problem.answerMode === value} data-problem-answer={value} onClick={() => patchProblem({ answerMode: value })} className={`min-h-10 rounded border px-2 py-2 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${problem.answerMode === value ? 'border-emerald-300 bg-emerald-950/40 text-emerald-100' : 'border-white/10 bg-white/[.03] text-slate-400'}`}>{title}</button>)}</div></fieldset>}
      <ModeQuestionTiming mode="problems" title="Problemas" draft={draft} setDraft={setDraft} disabled={disabled}/>
      <p className="rounded border border-amber-400/20 bg-amber-950/10 p-2 text-[11px] leading-relaxed text-amber-100/80">En una prueba cada problema cuenta una vez y una respuesta incorrecta se califica como error; no se repite automáticamente hasta acertar.</p>
      <ProblemSelectionPicker open={problemPickerOpen} selectedIds={problemIds} disabled={disabled} onChange={updateProblemIds} onClose={()=>setProblemPickerOpen(false)}/>
    </section>}
    {!selected.length && <p role="alert" className="rounded border border-amber-400/30 bg-amber-950/20 p-2 text-xs text-amber-100">Activa al menos un modo.</p>}
  </div>;
};
