import { useState, useEffect, useRef } from 'react';
import {
  fetchAllChecklists,
  insertChecklist, updateChecklistTitle, deleteChecklistById,
  insertTask, insertManyTasks,
  updateTaskCompleted, updateTaskText, updateTaskOrder,
  deleteTaskById, deleteManyTasks,
} from './db';

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────
const uid = () => Math.random().toString(36).slice(2, 10);
const ts  = () => new Date().toISOString();

function parseBulk(raw) {
  return raw.split('\n')
    .map(l => l.trim()).filter(Boolean)
    .map(line => {
      if (/^[A-Za-z][\w\s&/()-]+:$/.test(line))
        return { type: 'section', text: line.replace(/:$/, '') };
      const text = line.replace(/^(\d+[.)]\s*|[-*\u2022]\s*)/, '').trim();
      return text ? { type: 'task', text } : null;
    }).filter(Boolean);
}

// ─────────────────────────────────────────────────────────────────────────────
// TEMPLATES
// ─────────────────────────────────────────────────────────────────────────────
const TEMPLATES = {
  '🚀 Project Setup':  ['Install Node.js','Init git repo','Setup database','Configure .env','Install dependencies','Write README','Add CI pipeline','Deploy to staging'],
  '✈️ Travel Packing': ['Passport & ID','Book flights','Book hotel','Phone charger','Travel adapter','Toiletries','Medications','Local currency','Travel insurance','Notify bank'],
  '📚 Exam Prep':      ['Review lecture notes','Practice past papers','Make summary sheets','Join study group','Prepare stationery','Rest night before'],
  '🌅 Daily Routine':  ['Morning exercise','Healthy breakfast','Check emails','Deep work block','Lunch break','Afternoon tasks','Review tomorrow','Wind-down'],
  '🏠 Home Move':      ['Hire movers','Pack by room','Label all boxes','Notify utilities','Update address','Clean old place','Setup internet'],
  '🎯 Product Launch': ['Define target audience','Finalise MVP','QA & bug fixes','Write launch copy','Setup analytics','Prepare social posts','Email newsletter','Monitor post-launch'],
};

// ─────────────────────────────────────────────────────────────────────────────
// AI GENERATION
// ─────────────────────────────────────────────────────────────────────────────
async function aiGenerate(topic) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1000,
      messages: [{ role: 'user', content:
        `Create a detailed actionable checklist for: "${topic}".
Respond with ONLY valid JSON (no markdown, no extra text):
{"title":"<concise title>","sections":[{"name":"<section>","tasks":["task1","task2",...]}]}
Use 2-4 sections, 3-6 tasks each. Be specific and practical.` }]
    })
  });
  const data = await res.json();
  const text = (data.content || []).map(b => b.text || '').join('');
  return JSON.parse(text.replace(/```json|```/g, '').trim());
}

// ─────────────────────────────────────────────────────────────────────────────
// ICONS
// ─────────────────────────────────────────────────────────────────────────────
const PATHS = {
  plus:      <path d="M12 5v14M5 12h14" strokeWidth="2.2" strokeLinecap="round"/>,
  trash:     <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></>,
  check:     <polyline points="20 6 9 17 4 12" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>,
  edit:      <><path d="M11 4H4a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/></>,
  x:         <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
  chevD:     <polyline points="6 9 12 15 18 9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>,
  chevR:     <polyline points="9 18 15 12 9 6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>,
  list:      <><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></>,
  sparkles:  <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>,
  download:  <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></>,
  search:    <><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></>,
  grip:      <><circle cx="9" cy="5" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="5" r="1.1" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="9" cy="19" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="19" r="1.1" fill="currentColor" stroke="none"/></>,
  copy:      <><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></>,
  jsonIcon:  <><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></>,
  menu:      <><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></>,
  dbOk:      <><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><polyline points="9 16 11 18 15 14" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></>,
  dbWait:    <><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></>,
};

function Icon({ n, size = 16, style: st = {} }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8"
      style={{ display:'inline-block', flexShrink:0, verticalAlign:'middle', ...st }}>
      {PATHS[n]}
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PROGRESS BAR
// ─────────────────────────────────────────────────────────────────────────────
function ProgressBar({ done, total }) {
  const pct   = total === 0 ? 0 : Math.round((done / total) * 100);
  const color = pct === 100 ? '#22c55e' : pct >= 60 ? '#f59e0b' : '#6366f1';
  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', fontSize:11, color:'#64748b', marginBottom:5 }}>
        <span>{done} of {total} tasks done</span>
        <span style={{ fontWeight:700, color }}>{pct}%</span>
      </div>
      <div style={{ background:'#1e293b', borderRadius:99, height:6, overflow:'hidden' }}>
        <div style={{ width:`${pct}%`, background:color, height:'100%', borderRadius:99,
          transition:'width 0.5s cubic-bezier(.4,0,.2,1)',
          boxShadow: pct > 0 ? `0 0 8px ${color}88` : 'none' }}/>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// CHECKBOX
// ─────────────────────────────────────────────────────────────────────────────
function Checkbox({ checked, onChange }) {
  return (
    <button onClick={onChange} style={{
      width:20, height:20, minWidth:20, borderRadius:5,
      border:`2px solid ${checked ? '#6366f1' : '#334155'}`,
      background: checked ? '#6366f1' : 'transparent',
      display:'flex', alignItems:'center', justifyContent:'center',
      cursor:'pointer', transition:'all 0.15s', flexShrink:0,
    }}>
      {checked && <Icon n="check" size={11} style={{ color:'#fff', stroke:'#fff' }}/>}
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TASK ROW
// ─────────────────────────────────────────────────────────────────────────────
function TaskRow({ task, onToggle, onDelete, onEdit, onDragStart, onDragEnter, onDragEnd }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal]         = useState(task.text);
  const inputRef              = useRef();

  useEffect(() => { if (editing) inputRef.current?.focus(); }, [editing]);
  useEffect(() => { setVal(task.text); }, [task.text]);

  function commit() {
    const v = val.trim();
    if (v && v !== task.text) onEdit(v);
    setEditing(false);
  }

  return (
    <div draggable
      onDragStart={onDragStart} onDragEnter={onDragEnter}
      onDragEnd={onDragEnd}     onDragOver={e => e.preventDefault()}
      className="task-row"
      style={{
        display:'flex', alignItems:'center', gap:8,
        padding:'8px 10px', borderRadius:8, marginBottom:3,
        background: task.completed ? 'rgba(99,102,241,0.04)' : 'rgba(255,255,255,0.025)',
        border:'1px solid rgba(255,255,255,0.04)',
        opacity: task.completed ? 0.6 : 1, transition:'all 0.15s', cursor:'grab',
      }}>
      <span style={{ color:'#2d3f5c', lineHeight:0 }}><Icon n="grip" size={14}/></span>
      <Checkbox checked={task.completed} onChange={onToggle}/>
      {editing
        ? <input ref={inputRef} value={val}
            onChange={e => setVal(e.target.value)}
            onBlur={commit}
            onKeyDown={e => { if (e.key==='Enter') commit(); if (e.key==='Escape') { setVal(task.text); setEditing(false); } }}
            style={{ flex:1, background:'transparent', border:'none', outline:'none',
              color:'#e2e8f0', fontSize:13, fontFamily:'inherit' }}/>
        : <span onDoubleClick={() => setEditing(true)}
            style={{ flex:1, fontSize:13, color:'#cbd5e1', cursor:'text', lineHeight:1.5,
              textDecoration: task.completed ? 'line-through' : 'none' }}>
            {task.text}
          </span>}
      <button onClick={() => setEditing(true)} className="act"
        style={{ background:'none', border:'none', color:'#475569', cursor:'pointer', padding:2, lineHeight:0 }}>
        <Icon n="edit" size={13}/>
      </button>
      <button onClick={onDelete} className="act"
        style={{ background:'none', border:'none', color:'#ef4444', cursor:'pointer', padding:2, lineHeight:0 }}>
        <Icon n="trash" size={13}/>
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// APP
// ─────────────────────────────────────────────────────────────────────────────
export default function App() {
  const [checklists,   setChecklists]   = useState([]);
  const [activeId,     setActiveId]     = useState(null);
  const [dbStatus,     setDbStatus]     = useState('loading'); // loading|ready|saving|saved|error

  const [newTitle,     setNewTitle]     = useState('');
  const [sidebarOpen,  setSidebarOpen]  = useState(true);
  const [mode,         setMode]         = useState('single');
  const [taskInput,    setTaskInput]    = useState('');
  const [bulkInput,    setBulkInput]    = useState('');
  const [aiTopic,      setAiTopic]      = useState('');
  const [aiLoading,    setAiLoading]    = useState(false);
  const [search,       setSearch]       = useState('');
  const [filter,       setFilter]       = useState('all');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleVal,     setTitleVal]     = useState('');
  const [collapsed,    setCollapsed]    = useState({});
  const [toast,        setToast]        = useState(null);

  const dragFrom = useRef(null);
  const dragTo   = useRef(null);
  const titleRef = useRef();

  // ── LOAD from Supabase ─────────────────────────────────────────────────────
  useEffect(() => {
    setDbStatus('loading');
    fetchAllChecklists()
      .then(data => {
        setChecklists(data);
        if (data.length) setActiveId(data[0].id);
        setDbStatus('ready');
      })
      .catch(err => {
        console.error('Load error:', err);
        setDbStatus('error');
      });
  }, []);

  // ── Helpers ────────────────────────────────────────────────────────────────
  function showToast(msg, type = 'ok') {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2800);
  }

  async function withStatus(fn) {
    setDbStatus('saving');
    try {
      await fn();
      setDbStatus('saved');
    } catch (e) {
      console.error(e);
      setDbStatus('error');
      showToast('Database error — check console', 'err');
    }
  }

  const active = checklists.find(c => c.id === activeId) || null;

  function localUpdate(fn) {
    setChecklists(p => p.map(c => c.id === activeId ? fn(c) : c));
  }

  // ── Checklist ops ──────────────────────────────────────────────────────────
  async function createChecklist(title, tasks = []) {
    const id = uid();
    const cl = { id, title, tasks, created_at: ts() };
    setChecklists(p => [...p, cl]);
    setActiveId(id);
    await withStatus(async () => {
      await insertChecklist({ id, title });
      if (tasks.length) {
        await insertManyTasks(tasks.map((t, i) => ({
          id: t.id, checklist_id: id, text: t.text,
          completed: false, section: t.section || null, order_index: i,
        })));
      }
    });
    return cl;
  }

  async function handleDeleteChecklist(id) {
    setChecklists(p => p.filter(c => c.id !== id));
    setActiveId(p => p === id ? null : p);
    await withStatus(() => deleteChecklistById(id));
  }

  async function handleRenameChecklist(id, title) {
    setChecklists(p => p.map(c => c.id === id ? { ...c, title } : c));
    await withStatus(() => updateChecklistTitle(id, title));
  }

  // ── Task ops ───────────────────────────────────────────────────────────────
  async function addTask(text, section = null) {
    if (!active) return;
    const id          = uid();
    const order_index = active.tasks.length;
    const task        = { id, text, completed: false, section, order_index, created_at: ts() };
    localUpdate(c => ({ ...c, tasks: [...c.tasks, task] }));
    await withStatus(() => insertTask({ id, checklist_id: active.id, text, section, order_index }));
  }

  async function addBulk() {
    if (!active) return;
    const items = parseBulk(bulkInput);
    let sec = null, newTasks = [], offset = active.tasks.length;
    items.forEach((item, i) => {
      if (item.type === 'section') { sec = item.text; }
      else {
        newTasks.push({ id: uid(), text: item.text, completed: false,
          section: sec, order_index: offset + i, created_at: ts() });
      }
    });
    localUpdate(c => ({ ...c, tasks: [...c.tasks, ...newTasks] }));
    setBulkInput('');
    showToast(`Added ${newTasks.length} tasks!`);
    await withStatus(() => insertManyTasks(newTasks.map(t => ({
      id: t.id, checklist_id: active.id, text: t.text,
      completed: false, section: t.section || null, order_index: t.order_index,
    }))));
  }

  async function handleToggle(id) {
    const task = active?.tasks.find(t => t.id === id);
    if (!task) return;
    localUpdate(c => ({ ...c, tasks: c.tasks.map(t => t.id===id ? {...t, completed:!t.completed} : t) }));
    await withStatus(() => updateTaskCompleted(id, !task.completed));
  }

  async function handleDeleteTask(id) {
    localUpdate(c => ({ ...c, tasks: c.tasks.filter(t => t.id !== id) }));
    await withStatus(() => deleteTaskById(id));
  }

  async function handleEditTask(id, text) {
    localUpdate(c => ({ ...c, tasks: c.tasks.map(t => t.id===id ? {...t, text} : t) }));
    await withStatus(() => updateTaskText(id, text));
  }

  // ── Drag reorder ───────────────────────────────────────────────────────────
  async function onDragEnd() {
    if (!active || dragFrom.current === dragTo.current) return;
    const tasks = [...active.tasks];
    const fi = tasks.findIndex(t => t.id === dragFrom.current);
    const ti = tasks.findIndex(t => t.id === dragTo.current);
    if (fi < 0 || ti < 0) return;
    const [moved] = tasks.splice(fi, 1);
    tasks.splice(ti, 0, moved);
    localUpdate(c => ({ ...c, tasks }));
    dragFrom.current = dragTo.current = null;
    await withStatus(() => updateTaskOrder(tasks));
  }

  // ── AI ─────────────────────────────────────────────────────────────────────
  async function handleAI() {
    if (!aiTopic.trim()) return;
    setAiLoading(true);
    try {
      const result = await aiGenerate(aiTopic.trim());
      const tasks = [];
      (result.sections || []).forEach(sec =>
        (sec.tasks || []).forEach(text =>
          tasks.push({ id: uid(), text, completed: false, section: sec.name, created_at: ts() })
        )
      );
      await createChecklist(result.title || aiTopic, tasks);
      setAiTopic('');
      showToast(`✨ "${result.title}" — ${tasks.length} tasks created!`);
    } catch {
      showToast('AI generation failed — try again.', 'err');
    } finally {
      setAiLoading(false);
    }
  }

  // ── Templates ──────────────────────────────────────────────────────────────
  async function applyTemplate(name) {
    const tasks = TEMPLATES[name].map(text => ({
      id: uid(), text, completed: false, section: null, created_at: ts(),
    }));
    await createChecklist(name.replace(/^\S+\s/, ''), tasks);
    showToast('Template applied!');
  }

  // ── Quick actions ──────────────────────────────────────────────────────────
  async function markAll(completed) {
    localUpdate(c => ({ ...c, tasks: c.tasks.map(t => ({...t, completed})) }));
    await withStatus(async () => {
      await Promise.all((active?.tasks || []).map(t => updateTaskCompleted(t.id, completed)));
    });
  }

  async function deleteCompleted() {
    const ids = (active?.tasks || []).filter(t => t.completed).map(t => t.id);
    if (!ids.length) return;
    localUpdate(c => ({ ...c, tasks: c.tasks.filter(t => !t.completed) }));
    await withStatus(() => deleteManyTasks(ids));
  }

  // ── Export ─────────────────────────────────────────────────────────────────
  function dl(filename, content, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = filename;
    a.click();
  }
  function exportMD() {
    if (!active) return;
    dl(`${active.title}.md`,
      `# ${active.title}\n\n` + active.tasks.map(t => `- [${t.completed?'x':' '}] ${t.text}`).join('\n'),
      'text/markdown');
    showToast('Exported as Markdown!');
  }
  function exportJSON() {
    if (!active) return;
    dl(`${active.title}.json`, JSON.stringify(active, null, 2), 'application/json');
    showToast('Exported as JSON!');
  }
  function copyText() {
    if (!active) return;
    navigator.clipboard.writeText(
      `${active.title}\n\n` + active.tasks.map(t => `${t.completed?'☑':'☐'} ${t.text}`).join('\n')
    );
    showToast('Copied to clipboard!');
  }

  // ── Display ────────────────────────────────────────────────────────────────
  const displayTasks = (active?.tasks || []).filter(t => {
    if (filter === 'done'    && !t.completed) return false;
    if (filter === 'pending' &&  t.completed) return false;
    if (search && !t.text.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const grouped = displayTasks.reduce((acc, t) => {
    const k = t.section || '__';
    (acc[k] = acc[k] || []).push(t);
    return acc;
  }, {});

  const totalTasks = active?.tasks.length || 0;
  const doneTasks  = active?.tasks.filter(t => t.completed).length || 0;

  useEffect(() => { if (editingTitle) titleRef.current?.focus(); }, [editingTitle]);

  const DB_META = {
    loading: { label:'Loading…',     color:'#64748b', icon:'dbWait' },
    ready:   { label:'DB Connected', color:'#22c55e', icon:'dbOk'   },
    saving:  { label:'Saving…',      color:'#f59e0b', icon:'dbWait' },
    saved:   { label:'Saved to DB',  color:'#22c55e', icon:'dbOk'   },
    error:   { label:'DB Error',     color:'#ef4444', icon:'dbWait' },
  };
  const dm = DB_META[dbStatus] || DB_META.saving;

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div style={{ display:'flex', height:'100vh', background:'#070c18',
      fontFamily:"'DM Sans', system-ui, sans-serif", color:'#e2e8f0', overflow:'hidden' }}>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=Syne:wght@700;800&display=swap');
        *{box-sizing:border-box;margin:0;padding:0}
        ::-webkit-scrollbar{width:4px}
        ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:#1e293b;border-radius:99px}
        input::placeholder,textarea::placeholder{color:#2d3f5c}
        textarea{resize:none}
        button{font-family:inherit}
        .task-row:hover{background:rgba(99,102,241,0.07)!important}
        .task-row .act{opacity:0;transition:opacity 0.15s}
        .task-row:hover .act{opacity:1}
        .sl-item{cursor:pointer;padding:9px 10px;border-radius:8px;border:1px solid transparent;transition:all 0.15s;margin-bottom:3px}
        .sl-item:hover{background:rgba(255,255,255,0.04)!important}
        .sl-item.is-active{background:rgba(99,102,241,0.14)!important;border-color:rgba(99,102,241,0.35)!important}
        .sl-item .del-cl{opacity:0;transition:opacity 0.15s}
        .sl-item:hover .del-cl{opacity:0.55}
        .tmpl:hover{background:rgba(99,102,241,0.1)!important;border-color:rgba(99,102,241,0.3)!important;color:#a5b4fc!important}
        @keyframes su{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
        @keyframes fi{from{opacity:0}to{opacity:1}}
        @keyframes spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}
        .anim{animation:su 0.25s ease forwards}
        .fade{animation:fi 0.2s ease forwards}
      `}</style>

      {toast && (
        <div className="fade" style={{
          position:'fixed', top:18, right:18, zIndex:9999,
          background: toast.type === 'err' ? '#ef4444' : '#22c55e',
          color:'#fff', padding:'10px 18px', borderRadius:10,
          fontSize:13, fontWeight:600, boxShadow:'0 8px 32px rgba(0,0,0,0.5)',
        }}>{toast.msg}</div>
      )}

      {/* ══ SIDEBAR ══ */}
      <div style={{
        width: sidebarOpen ? 262 : 0, minWidth: sidebarOpen ? 262 : 0,
        background:'#0b1120', borderRight:'1px solid #0f172a',
        display:'flex', flexDirection:'column', overflow:'hidden',
        transition:'all 0.25s ease',
      }}>
        <div style={{ padding:'18px 14px 12px', borderBottom:'1px solid #0f172a' }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:14 }}>
            <span style={{ fontFamily:"'Syne',sans-serif", fontWeight:800, fontSize:18,
              color:'#6366f1', letterSpacing:'-0.5px' }}>✦ CheckFlow</span>
            <button onClick={() => setSidebarOpen(false)}
              style={{ background:'none', border:'none', color:'#475569', cursor:'pointer', lineHeight:0 }}>
              <Icon n="x" size={16}/>
            </button>
          </div>
          <div style={{ display:'flex', gap:6 }}>
            <input value={newTitle} onChange={e => setNewTitle(e.target.value)}
              onKeyDown={e => { if (e.key==='Enter' && newTitle.trim()) { createChecklist(newTitle.trim()); setNewTitle(''); }}}
              placeholder="New checklist name…"
              style={{ flex:1, background:'#111827', border:'1px solid #1e293b', borderRadius:7,
                padding:'7px 10px', fontSize:12, color:'#e2e8f0', outline:'none' }}/>
            <button onClick={() => { if (newTitle.trim()) { createChecklist(newTitle.trim()); setNewTitle(''); }}}
              style={{ background:'#6366f1', border:'none', borderRadius:7,
                padding:'7px 10px', color:'#fff', cursor:'pointer', lineHeight:0 }}>
              <Icon n="plus" size={15}/>
            </button>
          </div>
        </div>

        <div style={{ flex:1, overflowY:'auto', padding:'8px 10px' }}>
          {dbStatus === 'loading' && (
            <div style={{ textAlign:'center', padding:'32px 10px', color:'#2d3f5c', fontSize:12 }}>
              Connecting to database…
            </div>
          )}
          {dbStatus === 'error' && checklists.length === 0 && (
            <div style={{ padding:'16px 12px', background:'#1a0a0a', borderRadius:8,
              border:'1px solid #7f1d1d', margin:'8px 0', fontSize:12, color:'#fca5a5', lineHeight:1.7 }}>
              <strong>DB not connected.</strong><br/>
              Copy <code>.env</code> → <code>.env.local</code> and add your Supabase credentials.
            </div>
          )}
          {checklists.map(cl => {
            const done  = cl.tasks.filter(t => t.completed).length;
            const total = cl.tasks.length;
            const isAct = cl.id === activeId;
            return (
              <div key={cl.id} className={`sl-item ${isAct ? 'is-active' : ''}`}
                onClick={() => setActiveId(cl.id)}>
                <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                  <span style={{ fontSize:13, fontWeight: isAct ? 600 : 400,
                    color: isAct ? '#a5b4fc' : '#94a3b8', flex:1,
                    overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                    {cl.title}
                  </span>
                  <button className="del-cl" onClick={e => { e.stopPropagation(); handleDeleteChecklist(cl.id); }}
                    style={{ background:'none', border:'none', color:'#ef4444',
                      cursor:'pointer', padding:2, lineHeight:0 }}>
                    <Icon n="trash" size={12}/>
                  </button>
                </div>
                {total > 0 && (
                  <div style={{ marginTop:5 }}>
                    <div style={{ background:'#1a2438', borderRadius:99, height:3 }}>
                      <div style={{ width:`${(done/total)*100}%`,
                        background: isAct ? '#6366f1' : '#2d3f5c',
                        height:'100%', borderRadius:99, transition:'width 0.4s' }}/>
                    </div>
                    <span style={{ fontSize:10, color:'#3d5070', marginTop:2, display:'block' }}>
                      {done}/{total} · {Math.round((done/total)*100)}%
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* DB status footer */}
        <div style={{ padding:'10px 14px', borderTop:'1px solid #0f172a',
          display:'flex', alignItems:'center', gap:7 }}>
          <Icon n={dm.icon} size={13} style={{ color:dm.color }}/>
          <span style={{ fontSize:11, color:dm.color, fontWeight:600 }}>{dm.label}</span>
          <span style={{ marginLeft:'auto', fontSize:10, color:'#2d3f5c' }}>
            {checklists.length} lists
          </span>
        </div>
      </div>

      {/* ══ MAIN ══ */}
      <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
        <div style={{ padding:'12px 18px', borderBottom:'1px solid #0f172a',
          display:'flex', alignItems:'center', gap:10, background:'#090e1d' }}>
          {!sidebarOpen && (
            <button onClick={() => setSidebarOpen(true)}
              style={{ background:'none', border:'none', color:'#475569', cursor:'pointer', lineHeight:0 }}>
              <Icon n="menu" size={20}/>
            </button>
          )}
          {active ? (
            editingTitle
              ? <input ref={titleRef} value={titleVal}
                  onChange={e => setTitleVal(e.target.value)}
                  onBlur={() => { handleRenameChecklist(activeId, titleVal); setEditingTitle(false); }}
                  onKeyDown={e => { if (e.key==='Enter') { handleRenameChecklist(activeId, titleVal); setEditingTitle(false); }}}
                  style={{ flex:1, fontFamily:"'Syne',sans-serif", fontWeight:800, fontSize:20,
                    background:'transparent', border:'none', borderBottom:'2px solid #6366f1',
                    outline:'none', color:'#e2e8f0' }}/>
              : <h1 onDoubleClick={() => { setTitleVal(active.title); setEditingTitle(true); }}
                  style={{ flex:1, fontFamily:"'Syne',sans-serif", fontWeight:800, fontSize:20,
                    color:'#e2e8f0', cursor:'text', letterSpacing:'-0.5px',
                    display:'flex', alignItems:'center', gap:8 }}>
                  {active.title}
                  <Icon n="edit" size={13} style={{ color:'#334155' }}/>
                </h1>
          ) : (
            <h1 style={{ flex:1, fontFamily:"'Syne',sans-serif", fontWeight:800, fontSize:20, color:'#1e293b' }}>
              Select or create a checklist
            </h1>
          )}
          {active && (
            <div style={{ display:'flex', gap:6 }}>
              <button onClick={copyText}   title="Copy"     style={S.ib}><Icon n="copy"     size={15}/></button>
              <button onClick={exportMD}   title="Markdown" style={S.ib}><Icon n="download" size={15}/></button>
              <button onClick={exportJSON} title="JSON"     style={{...S.ib, background:'#112240'}}><Icon n="jsonIcon" size={15}/></button>
            </div>
          )}
        </div>

        {active ? (
          <div style={{ display:'flex', flex:1, overflow:'hidden' }}>
            <div style={{ flex:1, overflowY:'auto', padding:'16px 18px' }}>
              <div style={{ marginBottom:14, padding:'14px 16px', background:'#0b1120',
                borderRadius:12, border:'1px solid #0f172a' }}>
                <ProgressBar done={doneTasks} total={totalTasks}/>
                {doneTasks === totalTasks && totalTasks > 0 && (
                  <div style={{ textAlign:'center', marginTop:10, fontSize:13, color:'#22c55e', fontWeight:700 }}>
                    🎉 All tasks complete!
                  </div>
                )}
              </div>

              <div style={{ display:'flex', gap:8, marginBottom:14, alignItems:'center' }}>
                <div style={{ flex:1, position:'relative' }}>
                  <span style={{ position:'absolute', left:9, top:'50%', transform:'translateY(-50%)',
                    color:'#2d3f5c', lineHeight:0, pointerEvents:'none' }}>
                    <Icon n="search" size={13}/>
                  </span>
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tasks…"
                    style={{ width:'100%', background:'#0b1120', border:'1px solid #0f172a',
                      borderRadius:8, padding:'7px 10px 7px 28px', fontSize:12, color:'#e2e8f0', outline:'none' }}/>
                </div>
                {['all','pending','done'].map(f => (
                  <button key={f} onClick={() => setFilter(f)} style={{
                    padding:'6px 11px', borderRadius:7, fontSize:11, fontWeight:600, cursor:'pointer', border:'1px solid',
                    background:  filter===f ? '#6366f1' : '#0b1120',
                    borderColor: filter===f ? '#6366f1' : '#0f172a',
                    color:       filter===f ? '#fff'    : '#475569',
                    textTransform:'capitalize',
                  }}>{f}</button>
                ))}
              </div>

              {Object.entries(grouped).map(([sec, tasks]) => (
                <div key={sec} className="anim" style={{ marginBottom:12 }}>
                  {sec !== '__' && (
                    <button onClick={() => setCollapsed(p => ({...p, [sec]:!p[sec]}))} style={{
                      display:'flex', alignItems:'center', gap:6,
                      background:'none', border:'none', cursor:'pointer',
                      color:'#6366f1', fontSize:11, fontWeight:700,
                      letterSpacing:'0.08em', textTransform:'uppercase', marginBottom:6,
                    }}>
                      <Icon n={collapsed[sec] ? 'chevR' : 'chevD'} size={12}/>
                      {sec}
                      <span style={{ color:'#2d3f5c', fontWeight:400, textTransform:'none', fontSize:11 }}>
                        ({tasks.length})
                      </span>
                    </button>
                  )}
                  {!collapsed[sec] && tasks.map(task => (
                    <TaskRow key={task.id} task={task}
                      onToggle   ={() => handleToggle(task.id)}
                      onDelete   ={() => handleDeleteTask(task.id)}
                      onEdit     ={(v) => handleEditTask(task.id, v)}
                      onDragStart={() => { dragFrom.current = task.id; }}
                      onDragEnter={() => { dragTo.current   = task.id; }}
                      onDragEnd  ={onDragEnd}
                    />
                  ))}
                </div>
              ))}

              {displayTasks.length === 0 && (
                <div style={{ textAlign:'center', padding:'40px 20px', color:'#2d3f5c', fontSize:13 }}>
                  {active.tasks.length === 0
                    ? 'No tasks yet — add some using the panel on the right →'
                    : 'No tasks match your current filter.'}
                </div>
              )}
            </div>

            {/* right panel */}
            <div style={{ width:300, minWidth:300, background:'#090e1d',
              borderLeft:'1px solid #0f172a', padding:16, overflowY:'auto' }}>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:4, marginBottom:14 }}>
                {[['single','Single'],['bulk','Bulk'],['ai','✨ AI'],['template','Templates']].map(([m,lbl]) => (
                  <button key={m} onClick={() => setMode(m)} style={{
                    padding:'7px 4px', borderRadius:7, fontSize:11, fontWeight:600, cursor:'pointer', border:'1px solid',
                    background:  mode===m ? '#6366f1'     : 'transparent',
                    borderColor: mode===m ? '#6366f1'     : '#0f172a',
                    color:       mode===m ? '#fff'         : '#475569',
                  }}>{lbl}</button>
                ))}
              </div>

              {mode === 'single' && (
                <div className="anim">
                  <Lbl>ADD TASK</Lbl>
                  <textarea value={taskInput} onChange={e => setTaskInput(e.target.value)}
                    onKeyDown={e => { if (e.key==='Enter'&&!e.shiftKey) { e.preventDefault(); if (taskInput.trim()) { addTask(taskInput.trim()); setTaskInput(''); }}}}
                    placeholder="Type task… (Enter to add)" rows={3} style={S.ta}/>
                  <button onClick={() => { if (taskInput.trim()) { addTask(taskInput.trim()); setTaskInput(''); }}} style={S.pb}>
                    <Icon n="plus" size={14}/> Add Task
                  </button>
                </div>
              )}

              {mode === 'bulk' && (
                <div className="anim">
                  <Lbl>BULK ADD</Lbl>
                  <p style={{ fontSize:11, color:'#3d5070', marginBottom:8, lineHeight:1.7 }}>
                    Paste numbered, bulleted or plain lines.<br/>
                    End a line with <code style={{color:'#6366f1'}}>:</code> to create a section.
                  </p>
                  <textarea value={bulkInput} onChange={e => setBulkInput(e.target.value)}
                    placeholder={'Setup:\n1. Install Node\n2. Configure DB\n\nDeploy:\n- Build app\n- Push to server'}
                    rows={10} style={{...S.ta, fontFamily:'monospace', fontSize:11}}/>
                  <button onClick={addBulk} style={S.pb} disabled={!bulkInput.trim()}>
                    <Icon n="list" size={14}/> Parse &amp; Add All
                  </button>
                </div>
              )}

              {mode === 'ai' && (
                <div className="anim">
                  <Lbl>AI GENERATOR</Lbl>
                  <p style={{ fontSize:11, color:'#3d5070', marginBottom:8, lineHeight:1.7 }}>
                    Describe your goal — AI creates a full checklist with sections.
                  </p>
                  <textarea value={aiTopic} onChange={e => setAiTopic(e.target.value)}
                    placeholder="e.g. Launch a SaaS startup, Plan a wedding…"
                    rows={4} style={S.ta}/>
                  <button onClick={handleAI} disabled={aiLoading || !aiTopic.trim()} style={{
                    ...S.pb,
                    background: aiLoading ? '#1e293b' : 'linear-gradient(135deg,#6366f1,#8b5cf6)',
                    opacity: (!aiTopic.trim() && !aiLoading) ? 0.5 : 1,
                  }}>
                    {aiLoading
                      ? <><span style={{display:'inline-block',animation:'spin 1s linear infinite'}}>✦</span> Generating…</>
                      : <><Icon n="sparkles" size={14}/> Generate with AI</>}
                  </button>
                </div>
              )}

              {mode === 'template' && (
                <div className="anim">
                  <Lbl>STARTER TEMPLATES</Lbl>
                  {Object.entries(TEMPLATES).map(([name, tasks]) => (
                    <button key={name} className="tmpl" onClick={() => applyTemplate(name)} style={{
                      display:'flex', justifyContent:'space-between', alignItems:'center',
                      width:'100%', background:'#0b1120', border:'1px solid #0f172a',
                      borderRadius:8, padding:'10px 12px', cursor:'pointer',
                      marginBottom:6, color:'#94a3b8', fontSize:12, transition:'all 0.15s',
                    }}>
                      <span>{name}</span>
                      <span style={{ fontSize:11, color:'#3d5070' }}>{tasks.length} tasks</span>
                    </button>
                  ))}
                </div>
              )}

              {active.tasks.length > 0 && (
                <div style={{ marginTop:20, paddingTop:14, borderTop:'1px solid #0f172a' }}>
                  <Lbl>QUICK ACTIONS</Lbl>
                  <button onClick={() => markAll(true)}  style={S.gb}>✓ Mark all complete</button>
                  <button onClick={() => markAll(false)} style={{...S.gb, marginTop:4}}>○ Clear all checks</button>
                  <button onClick={deleteCompleted}      style={{...S.gb, marginTop:4, color:'#ef4444'}}>
                    <Icon n="trash" size={13}/> Delete completed ({doneTasks})
                  </button>
                </div>
              )}
            </div>
          </div>

        ) : (
          <div style={{ flex:1, display:'flex', flexDirection:'column',
            alignItems:'center', justifyContent:'center', gap:14 }}>
            <div style={{ fontSize:52, filter:'drop-shadow(0 0 24px #6366f155)' }}>✦</div>
            <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:800, fontSize:24, color:'#1e293b' }}>
              CheckFlow
            </div>
            {dbStatus === 'loading'
              ? <p style={{ fontSize:13, color:'#2d3f5c' }}>Connecting to database…</p>
              : <>
                  <p style={{ fontSize:13, color:'#2d3f5c', textAlign:'center', maxWidth:280, lineHeight:1.9 }}>
                    Create a new checklist using the sidebar,<br/>pick a template, or let AI build one.
                  </p>
                  <div style={{ display:'flex', gap:8, flexWrap:'wrap', justifyContent:'center', marginTop:6 }}>
                    {Object.keys(TEMPLATES).slice(0, 4).map(t => (
                      <button key={t} className="tmpl" onClick={() => applyTemplate(t)} style={{
                        background:'#0b1120', border:'1px solid #0f172a', borderRadius:8,
                        padding:'8px 14px', fontSize:12, color:'#6366f1', cursor:'pointer', transition:'all 0.15s',
                      }}>{t}</button>
                    ))}
                  </div>
                </>}
          </div>
        )}
      </div>
    </div>
  );
}

function Lbl({ children }) {
  return <p style={{ fontSize:10, fontWeight:700, letterSpacing:'0.1em', color:'#3d5070', marginBottom:8 }}>{children}</p>;
}

const S = {
  pb: { width:'100%', padding:'10px 14px', background:'#6366f1', border:'none',
    borderRadius:8, color:'#fff', fontWeight:600, fontSize:13, cursor:'pointer',
    display:'flex', alignItems:'center', justifyContent:'center', gap:6, transition:'opacity 0.15s' },
  gb: { width:'100%', padding:'8px 12px', background:'transparent',
    border:'1px solid #0f172a', borderRadius:7, color:'#475569',
    fontSize:12, cursor:'pointer', display:'flex', alignItems:'center', gap:6 },
  ib: { background:'#0b1120', border:'1px solid #0f172a', borderRadius:7,
    padding:'6px 9px', color:'#475569', cursor:'pointer', display:'flex', alignItems:'center', lineHeight:0 },
  ta: { width:'100%', background:'#0b1120', border:'1px solid #0f172a',
    borderRadius:8, padding:'10px 12px', fontSize:13, color:'#e2e8f0',
    outline:'none', marginBottom:8, display:'block' },
};
