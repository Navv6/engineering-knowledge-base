// 명령 팔레트(/ 또는 Ctrl·⌘+K): 글 검색 + 화면 이동. 결과는 방향키로 고르고 Enter로 연다.
import { useEffect, useMemo, useRef, useState } from 'react';
import { search } from '../core.js';
import { KB, loadFullSearch, TRACK_KO } from './data.js';
import { navigate } from './router.js';

const PLACES = [
  ['오늘', '/'], ['서재 · 전체', '/library'], ['서재 · Foundations', '/library/foundations'], ['서재 · Engineering', '/library/engineering'],
  ['서재 · 기술 동향', '/library/trends'], ['서재 · 도메인 노트', '/library/domain'], ['지도 · 분야', '/map'], ['지도 · 개념 탐색', '/map/concepts'],
  ['복습 · 오늘 복습', '/review'], ['복습 · 문항 전체(Interview)', '/review/questions'], ['복습 · 주간 복습', '/review/weekly'],
  ['나 · 진행', '/me'], ['나 · Skill Gap', '/me/gap'], ['나 · 설정(글꼴·테마)', '/me/settings'], ['나 · 계정·백업', '/me/account'],
];

export function Palette({ onClose }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const [full, setFull] = useState(KB.fullText);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const backTo = useRef(document.activeElement);

  useEffect(() => {
    inputRef.current?.focus();
    loadFullSearch().then(() => setFull(true)).catch(() => {});
    return () => { try { backTo.current?.focus?.(); } catch { /* 이전 요소가 사라짐 */ } };
  }, []);

  const results = useMemo(() => {
    const places = PLACES.filter(([t]) => !q.trim() || t.toLowerCase().includes(q.trim().toLowerCase())).map(([t, to]) => ({ kind: 'place', key: to, title: t, to }));
    if (!q.trim()) return places.slice(0, 8);
    const arts = search(KB.INDEX, q).slice(0, 12).map((r) => ({ kind: 'article', key: r.id, a: KB.ART[r.id], snippet: r.snippet, to: `/a/${r.id}` }));
    return [...arts, ...places.slice(0, 4)];
  }, [q, full]);

  useEffect(() => { setSel(0); }, [q]);
  useEffect(() => { listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [sel]);

  const go = (r) => { if (!r) return; onClose(); navigate(r.to); };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(results.length - 1, s + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (q.trim() && !results.length) { onClose(); navigate(`/library?q=${encodeURIComponent(q)}`); } else go(results[sel]); }
    else if (e.key === 'Tab') e.preventDefault(); // 포커스를 대화상자 안에 둔다
  };

  return <div className="palette-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="palette" role="dialog" aria-modal="true" aria-label="검색 및 이동">
      <div className="palette-input">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input ref={inputRef} id="palette-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="글 제목·개념·본문 검색, 또는 화면 이름" autoComplete="off"
          role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={results[sel] ? `pal-${sel}` : undefined} />
        <kbd>Esc</kbd>
      </div>
      <ul id="palette-list" ref={listRef} role="listbox" className="palette-list">
        {results.map((r, i) => (
          <li key={`${r.kind}-${r.key}`} id={`pal-${i}`} role="option" aria-selected={i === sel} onMouseEnter={() => setSel(i)} onClick={() => go(r)}>
            {r.kind === 'article'
              ? <><span className="pal-kind">{TRACK_KO[r.a.track]}</span><span className="pal-title">{r.a.title}<small className="mono muted"> {r.a.id}</small></span>{r.snippet ? <span className="pal-snip">{r.snippet}</span> : null}</>
              : <><span className="pal-kind">이동</span><span className="pal-title">{r.title}</span></>}
          </li>
        ))}
        {q.trim() && !results.length ? <li className="pal-empty">"{q}"에 맞는 글이 없습니다. Enter를 누르면 서재 검색으로 갑니다.</li> : null}
      </ul>
      <p className="palette-foot small muted">↑↓ 고르기 · Enter 열기 · Esc 닫기{full ? '' : ' · 본문 검색 색인을 불러오는 중'}</p>
    </div>
  </div>;
}
