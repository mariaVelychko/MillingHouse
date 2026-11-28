import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './Icon.jsx';
import { heroSlides } from '../lib/heroSlides.js';

const DELAY = 6500;
const pad = n => String(n).padStart(2, '0');

export default function HeroSlider({ slides = heroSlides, delay = DELAY }) {
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(!reduced);
  const [hold, setHold] = useState(false);
  const touchX = useRef(null);
  const count = slides.length;

  const go = useCallback(i => setIndex((i + count) % count), [count]);

  useEffect(() => {
    if (!playing || hold || count < 2) return undefined;
    const timer = setTimeout(() => setIndex(i => (i + 1) % count), delay);
    return () => clearTimeout(timer);
  }, [playing, hold, index, count, delay]);

  const onKeyDown = event => {
    if (event.key === 'ArrowLeft') go(index - 1);
    if (event.key === 'ArrowRight') go(index + 1);
  };
  const onTouchStart = event => { touchX.current = event.touches[0].clientX; };
  const onTouchEnd = event => {
    if (touchX.current == null) return;
    const dx = event.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
  };

  return (
    <div
      className="hero-slider"
      role="region"
      aria-roledescription="слайдер"
      aria-label="Головні пропозиції"
      onKeyDown={onKeyDown}
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={() => setHold(false)}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className="hero-slides" aria-live={playing && !hold ? 'off' : 'polite'}>
        {slides.map((slide, i) => {
          const active = i === index;
          const Heading = i === 0 ? 'h1' : 'h2';
          return (
            <div
              key={slide.id}
              className={`hero-slide${active ? ' is-active' : ''}`}
              role="group"
              aria-roledescription="слайд"
              aria-label={`${i + 1} з ${count}`}
              aria-hidden={active ? undefined : true}
              inert={active ? undefined : ''}
            >
              <div className="container home-hero__layout">
                <div className="home-hero__content">
                  <p className="eyebrow">{slide.eyebrow}</p>
                  <Heading className="hero-title" id={i === 0 ? 'hero-title' : undefined}>{slide.title} <span>{slide.accent}</span></Heading>
                  <p className="lead">{slide.lead}</p>
                  <div className="button-row">
                    <Link className="button button--primary" to={slide.primary.to}>{slide.primary.label} <Icon name="arrow" /></Link>
                    <Link className="button button--outline" to={slide.secondary.to}>{slide.secondary.label}</Link>
                  </div>
                </div>
              </div>
              <div className="home-hero__figure">
                <img
                  src={`/assets/img/hero/${slide.image}.webp`}
                  srcSet={`/assets/img/hero/${slide.image}-640.webp 640w, /assets/img/hero/${slide.image}.webp 1000w`}
                  sizes="(max-width: 700px) 100vw, 67vw"
                  alt={slide.alt}
                  style={{ objectPosition: slide.position }}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                />
              </div>
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <>
          <button type="button" className="hero-control hero-nav hero-nav--prev" onClick={() => go(index - 1)} aria-label="Попередній слайд"><Icon name="arrow" /></button>
          <button type="button" className="hero-control hero-nav hero-nav--next" onClick={() => go(index + 1)} aria-label="Наступний слайд"><Icon name="arrow" /></button>
        </>
      )}

      {count > 1 && (
        <div className="hero-controls container">
          <button type="button" className="hero-control hero-control--play" onClick={() => setPlaying(p => !p)} aria-label={playing ? 'Призупинити слайдер' : 'Запустити слайдер'}>
            {playing
              ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6v12M16 6v12" /></svg>
              : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5z" /></svg>}
          </button>
          <span className="hero-counter" aria-hidden="true"><b>{pad(index + 1)}</b> / {pad(count)}</span>
          <div className="hero-dots">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                className={`hero-dot${i === index ? ' is-active' : ''}${i === index && playing && !hold ? ' is-running' : ''}`}
                style={{ '--hero-delay': `${delay}ms` }}
                aria-label={`Слайд ${i + 1}: ${slide.title} ${slide.accent}`}
                aria-current={i === index ? 'true' : undefined}
                onClick={() => go(i)}
              ><i /></button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
