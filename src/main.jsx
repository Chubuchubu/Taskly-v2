import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Search, MapPin, Plus, SlidersHorizontal, Bell, Menu, X, ArrowUpRight, Clock3, Star, ShieldCheck, ChevronDown, Navigation, LocateFixed, Leaf, Sparkles, Truck, Hammer, Dog, Paintbrush, Snowflake, Check, ArrowLeft, ImagePlus, CalendarDays, Euro, UserRound, MessageCircle, Heart, MoreHorizontal } from 'lucide-react';
import './styles.css';

const categories = [
  { name: 'All jobs', icon: Sparkles }, { name: 'Gardening', icon: Leaf }, { name: 'Cleaning', icon: Paintbrush },
  { name: 'Moving', icon: Truck }, { name: 'Handywork', icon: Hammer }, { name: 'Pet care', icon: Dog }, { name: 'Snow work', icon: Snowflake },
];
const initialJobs = [
  { id: 1, title: 'Help with a garden cleanup', category: 'Gardening', price: 45, area: 'Matinkylä', time: 'Today, 14:00', duration: 'About 2 hours', distance: '0.8 km', lat: 48, left: 47, color: 'green', emoji: '🌿', desc: 'Looking for an extra pair of hands to tidy up our small courtyard garden. Raking, weeding and a little pruning. Tools provided!', posted: '12 min ago', urgent: true },
  { id: 2, title: 'End-of-lease studio clean', category: 'Cleaning', price: 85, area: 'Matinkylä', time: 'Tomorrow, flexible', duration: 'About 3 hours', distance: '1.4 km', lat: 62, left: 26, color: 'blue', emoji: '✨', desc: 'A deep clean for a 34m² studio before handing over the keys. Cleaning supplies are here. Experience preferred.', posted: '28 min ago' },
  { id: 3, title: 'Carry a sofa up to 3rd floor', category: 'Moving', price: 35, area: 'Matinkylä', time: 'Today, 17:30', duration: 'About 30 minutes', distance: '1.9 km', lat: 72, left: 56, color: 'orange', emoji: '📦', desc: 'Need one strong person to help carry a sofa upstairs. Should take no more than 30 minutes. Lift is too small, sorry!', posted: '46 min ago', urgent: true },
  { id: 4, title: 'Fix a wobbly kitchen shelf', category: 'Handywork', price: 30, area: 'Matinkylä', time: 'Sat, 10:00', duration: 'About 1 hour', distance: '1.3 km', lat: 26, left: 61, color: 'purple', emoji: '🔧', desc: 'One wall shelf needs re-mounting and a couple of hooks need putting up. I have the hardware, bring your own tools.', posted: '1 hr ago' },
  { id: 5, title: 'Water plants while I’m away', category: 'Gardening', price: 25, area: 'Matinkylä', time: 'This weekend', duration: 'About 30 minutes per visit', distance: '2.1 km', lat: 79, left: 34, color: 'green', emoji: '🪴', desc: 'About 15 houseplants need a good drink twice this weekend. Quick, easy job for a fellow plant person.', posted: '2 hrs ago' },
  { id: 6, title: 'Walk a very good golden retriever', category: 'Pet care', price: 20, area: 'Matinkylä', time: 'Today, 16:00', duration: 'About 1 hour', distance: '2.6 km', lat: 18, left: 34, color: 'orange', emoji: '🐕', desc: 'Our friendly 4-year-old golden loves long walks. One hour around the park. Leash and treats included!', posted: '3 hrs ago' },
];
const fmt = n => `€${n}`;

function App() {
  const [jobs, setJobs] = useState(initialJobs);
  const [activeCategory, setActiveCategory] = useState('All jobs');
  const [selected, setSelected] = useState(null);
  const [detailJob, setDetailJob] = useState(null);
  const [view, setView] = useState('map');
  const [query, setQuery] = useState('');
  const [showPost, setShowPost] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [available, setAvailable] = useState(false);
  const [maxPrice, setMaxPrice] = useState(150);
  const [maxDistance, setMaxDistance] = useState(10);
  const [saved, setSaved] = useState([]);
  const [toast, setToast] = useState('');

  const visibleJobs = useMemo(() => jobs.filter(job =>
    (activeCategory === 'All jobs' || job.category === activeCategory) && job.price <= maxPrice && parseFloat(job.distance) <= maxDistance &&
    (!query || `${job.title} ${job.area} ${job.category}`.toLowerCase().includes(query.toLowerCase()))
  ), [jobs, activeCategory, query, maxPrice, maxDistance]);

  const notify = msg => { setToast(msg); setTimeout(() => setToast(''), 2600); };
  const pickJob = job => { setSelected(job); setDetailJob(job); setView('map'); };
  const toggleSaved = id => setSaved(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
  const dismissWebKeyboard = e => {
    if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA)$/.test(active.tagName)) active.blur();
  };

  return <div className="app-shell" onPointerDownCapture={dismissWebKeyboard}>
    <header className="topbar">
      <a className="brand" href="#" onClick={e => { e.preventDefault(); setView('map'); setSelected(null); }}><span className="brand-mark">t</span><span>taskly<span className="brand-dot">.</span></span></a>
      <div className="top-location"><MapPin size={16} fill="currentColor"/><span>Matinkylä</span><ChevronDown size={14}/></div>
      <div className="top-search"><Search size={17}/><input aria-label="Search jobs" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search jobs, areas..."/><kbd>⌘ K</kbd></div>
      <nav className="top-links"><button className={view === 'map' ? 'nav-active' : ''} onClick={() => setView('map')}>Explore</button><button className={view === 'activity' ? 'nav-active' : ''} onClick={() => setView('activity')}>My activity</button></nav>
      <button className="icon-btn notification" aria-label="Notifications" onClick={() => notify('You’re all caught up!')}><Bell size={19}/><i/></button>
      <button className="avatar" onClick={() => notify('Profile settings are coming soon.')}>A</button>
      <button className="mobile-menu" aria-label="Menu" onClick={() => setView(view === 'activity' ? 'map' : 'activity')}><Menu size={21}/></button>
    </header>

    <main className="main-area">
      <section className="explore-column">
        {view === 'activity' ? <Activity jobs={jobs} saved={saved} onBrowse={() => setView('map')} onSelect={pickJob}/> : <>
          <div className="heading-row"><div><div className="eyebrow"><span className="live-dot"/> THE NEIGHBOURHOOD BOARD</div><h1>Good help, <em>close by.</em></h1><p className="subheading">Little jobs. Local people. A better kind of busy.</p></div><button className="post-button" onClick={() => setShowPost(true)}><Plus size={18}/> Post a job</button></div>
          <div className="category-row">{categories.map(({name, icon: Icon}) => <button key={name} onClick={() => setActiveCategory(name)} className={`category-chip ${activeCategory === name ? 'selected-chip' : ''}`}><Icon size={15}/>{name}</button>)}</div>
          <div className="list-toolbar"><div className="results-label"><strong>{visibleJobs.length} jobs</strong><span>near you</span></div><button className={`filter-button ${showFilters ? 'filter-on' : ''}`} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal size={15}/> Filters {(maxPrice < 150 || maxDistance < 10) && <span className="filter-count">1</span>}</button><button className="sort-button" onClick={() => notify('Showing newest jobs first')}>Recommended <ChevronDown size={14}/></button></div>
          {showFilters && <div className="filters-panel"><label>Max price <b>€{maxPrice}</b><input type="range" min="10" max="150" step="5" value={maxPrice} onChange={e => setMaxPrice(+e.target.value)}/></label><label>Within <b>{maxDistance} km</b><input type="range" min="1" max="10" value={maxDistance} onChange={e => setMaxDistance(+e.target.value)}/></label><button onClick={() => {setMaxPrice(150);setMaxDistance(10)}}>Reset</button></div>}
          <div className="job-list">{visibleJobs.map(job => <JobCard key={job.id} job={job} selected={selected?.id === job.id} saved={saved.includes(job.id)} onClick={() => pickJob(job)} onSave={() => toggleSaved(job.id)}/>)}</div>
          {visibleJobs.length === 0 && <div className="empty-state"><span>🪴</span><h3>No jobs found just yet</h3><p>Try another category or adjust your filters.</p><button onClick={() => {setActiveCategory('All jobs');setQuery('');setMaxPrice(150);setMaxDistance(10)}}>Clear filters</button></div>}
          <button className="load-more" onClick={() => notify('You’re all caught up — check back soon!')}>You’re all caught up <span>✦</span></button>
        </>}
      </section>

      <section className="map-column">
        <div className="map-topline"><div className="map-title"><span className="map-live"/> Live around <strong>Matinkylä</strong></div><button className={`availability ${available ? 'is-available' : ''}`} onClick={() => {setAvailable(!available);notify(!available ? 'You’re now visible to nearby customers.' : 'You’re now unavailable.')}}><span/>{available ? 'Available' : 'Go available'}<ChevronDown size={13}/></button></div>
        <div className="map-canvas" aria-label="Map of job locations in Matinkylä">
          <div className="map-art"><div className="land-shape land-north"/><div className="land-shape land-east"/><div className="water water-left"/><div className="water water-bottom"/><div className="water water-right"/>
            <svg className="roads" viewBox="0 0 900 760" preserveAspectRatio="none" aria-hidden="true"><path d="M-30 118 C160 160 235 95 390 163 S690 177 940 102"/><path d="M-20 240 C170 190 265 290 430 244 S690 285 940 210"/><path d="M-30 380 C140 310 266 408 410 365 S700 420 940 338"/><path d="M-20 525 C120 470 252 550 415 500 S730 553 940 450"/><path d="M88 -20 C130 150 85 270 148 440 S205 670 163 790"/><path d="M270 -20 C300 130 245 280 319 420 S341 635 303 790"/><path d="M485 -30 C450 140 522 260 472 405 S528 644 486 800"/><path d="M655 -20 C604 140 697 285 641 435 S714 656 665 790"/><path d="M820 -30 C754 120 832 290 782 432 S840 672 806 790"/><path className="major-road" d="M-20 320 C185 355 235 205 438 284 S720 300 930 255"/><path className="major-road" d="M195 -10 C226 153 353 260 440 382 S510 605 570 770"/></svg>
            <span className="map-label label-kallio">MATINKYLÄ</span><span className="map-label label-hakaniemi">MATINKYLÄ</span><span className="map-label label-center">MATINKYLÄ</span><span className="map-label label-ullan">MATINKYLÄ</span><span className="map-label label-kaarti">ISO OMENA</span><span className="map-label label-park">MATINKYLÄ</span><span className="map-label label-water">MATINKYLÄ</span>
            {visibleJobs.map(job => <button key={job.id} className={`map-pin ${job.color} ${selected?.id === job.id ? 'pin-selected' : ''}`} style={{left:`${job.left}%`,top:`${job.lat}%`}} onClick={() => pickJob(job)} aria-label={`${job.title}, ${fmt(job.price)}`}><span>{fmt(job.price)}</span><i/></button>)}
            <button className="you-pin" style={{left:'48%',top:'49%'}} aria-label="Your approximate location"><span/><i/></button>
          </div>
          <button className="locate-button" onClick={() => notify('Showing jobs around Matinkylä.')} aria-label="Recenter map"><LocateFixed size={18}/></button>
          <div className="map-zoom"><button aria-label="Zoom in" onClick={() => notify('Zoom in')}>+</button><button aria-label="Zoom out" onClick={() => notify('Zoom out')}>−</button></div>
          {selected && <div className="map-popover"><button className="popover-close" onClick={() => setSelected(null)} aria-label="Close"><X size={15}/></button><span className={`mini-icon ${selected.color}`}>{selected.emoji}</span><div><b>{selected.title}</b><span>{selected.area} · {selected.distance}</span></div><strong>{fmt(selected.price)}</strong></div>}
          <div className="map-legend"><span><i/>Your area</span><span><i className="legend-job"/>Open jobs</span><span className="map-credit">© OpenStreetMap contributors</span></div>
        </div>
        <div className="map-bottom"><div className="bottom-note"><div className="bottom-icon"><Navigation size={17}/></div><div><b>Right around the corner</b><span>Explore {visibleJobs.length} local jobs on the map</span></div></div><button onClick={() => setView('activity')}>Your activity <ArrowUpRight size={16}/></button></div>
        <div className="trust-strip"><div><ShieldCheck size={17}/><span>Verified neighbours</span></div><i/><div><Star size={16} fill="currentColor"/><span>Rated after every job</span></div><i/><div><Heart size={16}/><span>Made for Matinkylä</span></div></div>
      </section>
    </main>
    <footer className="mobile-tabbar"><button className="tab-active" onClick={() => setView('map')}><MapPin size={19}/><span>Explore</span></button><button onClick={() => setShowPost(true)}><Plus size={19}/><span>Post</span></button><button onClick={() => setView('activity')}><UserRound size={19}/><span>Activity</span></button></footer>
    {showPost && <PostModal onClose={() => setShowPost(false)} onSubmit={job => {setJobs([job,...jobs]);setActiveCategory('All jobs');setSelected(job);setShowPost(false);setView('map');notify('Your job is live on the neighbourhood board!')}}/>}
    {detailJob && <TaskModal key={detailJob.id} job={detailJob} onClose={() => setDetailJob(null)} onApply={() => {setDetailJob(null);setSelected(null);notify('Your application has been sent!')}}/>}
    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
  </div>;
}

function JobCard({job, selected, saved, onClick, onSave}) {
  return <article className={`job-card ${selected ? 'job-selected' : ''}`} onClick={onClick}>
    <div className={`job-art ${job.color}`}><span>{job.emoji}</span><div className="art-sun"/><div className="art-hill"/></div>
    <div className="job-content"><div className="card-meta"><span className={`category-label ${job.color}`}>{job.category}</span>{job.urgent && <span className="urgent-label"><i/>Soon</span>}<button className={`save-button ${saved ? 'saved' : ''}`} aria-label={saved ? 'Remove saved job' : 'Save job'} onClick={e => {e.stopPropagation();onSave()}}><Heart size={17} fill={saved ? 'currentColor' : 'none'}/></button></div>
      <h3>{job.title}</h3><p className="job-description">{job.desc}</p><div className="job-details"><span><MapPin size={13}/>{job.area} <i>·</i> {job.distance}</span><span><Clock3 size={13}/>{job.time}</span></div><div className="job-estimate">⌛ Estimated: {job.duration || 'Not specified'}</div>
      <div className="card-footer"><div className="poster"><div className="poster-avatar">{job.id % 2 ? 'E' : 'M'}</div><span>Neighbour <b>·</b> <Star size={11} fill="currentColor"/> 4.9</span></div><div className="price">{fmt(job.price)}<small> total</small></div></div>
    </div>
  </article>
}

function Activity({jobs, saved, onBrowse, onSelect}) {
  const [tab, setTab] = useState('Saved');
  const savedJobs = jobs.filter(j => saved.includes(j.id));
  return <div className="activity-view"><div className="eyebrow"><span className="live-dot"/> YOUR TASKLY</div><h1>Your <em>activity.</em></h1><p className="subheading">Keep track of the good things happening nearby.</p><div className="activity-tabs"><button className={tab==='Saved'?'active':''} onClick={()=>setTab('Saved')}>Saved jobs <span>{saved.length}</span></button><button className={tab==='Bookings'?'active':''} onClick={()=>setTab('Bookings')}>Bookings</button><button className={tab==='Posted'?'active':''} onClick={()=>setTab('Posted')}>Posted by you</button></div>{tab==='Saved' ? savedJobs.length ? <div className="job-list">{savedJobs.map(j=><JobCard key={j.id} job={j} onClick={()=>onSelect(j)} saved onSave={()=>{}}/>)}</div> : <div className="empty-state"><span>♡</span><h3>Save a job for later</h3><p>Tap the heart on any job and it’ll show up here.</p><button onClick={onBrowse}>Explore nearby jobs</button></div> : <div className="empty-state"><span>{tab==='Bookings'?'📋':'✍️'}</span><h3>Nothing here yet</h3><p>{tab==='Bookings'?'Once you book or accept a job, you’ll find it here.':'Jobs you post will appear here.'}</p><button onClick={onBrowse}>Explore nearby jobs</button></div>}</div>
}

function TaskModal({job,onClose,onApply}) {
  const [applying,setApplying] = useState(false);
  const [message,setMessage] = useState('');
  return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className="task-modal" role="dialog" aria-modal="true" aria-label={`${job.title} task details`}><button className="modal-close task-close" onClick={onClose} aria-label="Close"><X size={19}/></button><span className={`mini-icon ${job.color} task-icon`}>{job.emoji}</span><span className={`category-label ${job.color}`}>{job.category}</span><h2>{job.title}</h2><p className="task-location"><MapPin size={14}/>{job.area} · {job.distance}<span>·</span><Clock3 size={14}/>{job.time}</p><p className="task-description">{job.desc}</p><div className="task-estimate"><span>⌛</span><div><small>Estimated task duration</small><strong>{job.duration || 'Not specified'}</strong></div></div><div className="task-budget"><span>Offered budget</span><strong>{fmt(job.price)}</strong></div>{applying&&<label className="application-message">Message to the customer <textarea rows="3" value={message} onChange={e=>setMessage(e.target.value)} placeholder="Tell them why you’re a good fit (optional)"/></label>}<div className="task-actions"><button className="cancel-button" onClick={onClose}>Close</button><button className="continue-button" onClick={()=>applying?onApply():setApplying(true)}>{applying?'Send application':'Apply for this task'} <ArrowUpRight size={16}/></button></div></section></div>
}

function PostModal({onClose,onSubmit}) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({title:'',category:'Gardening',description:'',price:'',area:'Matinkylä',time:'Today, flexible',duration:'1 hour'});
  const [error,setError] = useState('');
  const update = (key,value) => setForm(f=>({...f,[key]:value}));
  const submit = e => {e.preventDefault();if(!form.title.trim()||!form.price||!form.description.trim()){setError('Add a title, description and price to continue.');return} const job={...form,id:Date.now(),price:+form.price,duration:`About ${form.duration}`,distance:'1.0 km',lat:42,left:52,color:({Gardening:'green',Cleaning:'blue',Moving:'orange',Handywork:'purple','Pet care':'orange','Snow work':'blue'})[form.category],emoji:({Gardening:'🌿',Cleaning:'✨',Moving:'📦',Handywork:'🔧','Pet care':'🐕','Snow work':'❄️'})[form.category],posted:'just now',desc:form.description};onSubmit(job)};
  return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><form className="post-modal" onSubmit={submit}><div className="modal-head"><div><span className="eyebrow"><span className="live-dot"/> THE NEIGHBOURHOOD BOARD</span><h2>{step===1?'Post a little job':'Make it yours.'}</h2><p>{step===1?'A few details, and the right person will find you.':'Add the details neighbours need to lend a hand.'}</p></div><button type="button" className="modal-close" onClick={onClose}><X size={19}/></button></div><div className="step-indicator"><span className="step-active"/><span className={step===2?'step-active':''}/><small>STEP {step} OF 2</small></div>
    {step===1 ? <div className="form-body"><label>What kind of help do you need?<div className="modal-categories">{categories.slice(1).map(({name,icon:Icon})=><button type="button" key={name} className={form.category===name?'modal-cat-active':''} onClick={()=>update('category',name)}><Icon size={17}/>{name}</button>)}</div></label><label>Give it a short title<input autoFocus placeholder="e.g. Help with a garden cleanup" value={form.title} onChange={e=>update('title',e.target.value)}/></label><label>Tell us a little more<textarea rows="3" placeholder="What needs doing? Anything useful to know?" value={form.description} onChange={e=>update('description',e.target.value)}/></label><button className="add-photo" type="button" onClick={()=>setError('Photo uploads are coming soon.')}><ImagePlus size={17}/> Add photos <span>Optional</span></button></div> : <div className="form-body"><div className="form-grid"><label>What’s your budget?<div className="money-input"><Euro size={16}/><input type="number" min="5" placeholder="45" value={form.price} onChange={e=>update('price',e.target.value)}/><span>EUR</span></div></label><label>When do you need it?<div className="select-wrap"><CalendarDays size={16}/><select value={form.time} onChange={e=>update('time',e.target.value)}><option>Today, flexible</option><option>Today, 14:00</option><option>Tomorrow, flexible</option><option>This weekend</option><option>Next week</option></select><ChevronDown size={14}/></div></label></div><label>Estimated task duration<div className="select-wrap"><Clock3 size={16}/><select value={form.duration} onChange={e=>update('duration',e.target.value)}>{['30 minutes','1 hour','2 hours','3 hours','Half day','Full day','More than a day'].map(d=><option key={d}>{d}</option>)}</select><ChevronDown size={14}/></div></label><label>Launch area<div className="select-wrap"><MapPin size={16}/><select value="Matinkylä" disabled><option>Matinkylä</option></select></div></label><div className="privacy-note"><ShieldCheck size={17}/><span>Your exact address stays private until you confirm a booking.</span></div><div className="price-note">A fair price helps your job find the right neighbour. <b>Taskly takes 15% after completion.</b></div></div>}
    {error&&<div className="form-error">{error}</div>}<div className="modal-actions">{step===2&&<button type="button" className="back-button" onClick={()=>{setStep(1);setError('')}}><ArrowLeft size={16}/> Back</button>}<button type="button" className="cancel-button" onClick={onClose}>Cancel</button>{step===1?<button type="button" className="continue-button" onClick={()=>{if(!form.title.trim()||!form.description.trim()){setError('Add a title and a short description first.');return}setError('');setStep(2)}}>Continue <ArrowUpRight size={16}/></button>:<button type="submit" className="continue-button">Post your job <ArrowUpRight size={16}/></button>}</div>
  </form></div>
}

createRoot(document.getElementById('root')).render(<App/>);
