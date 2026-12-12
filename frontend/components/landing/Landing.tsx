'use client';

import { useEffect, useRef } from 'react';
import './landing.css';
import { markup } from './markup';
import { mountLanding } from './scene';

/**
 * CrackSight landing page: a bridge that runs from dawn to night as you scroll,
 * with a dither burst, follow text and liquid glass.
 * Edit the words and links in ./markup.js.
 */
export default function Landing() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const destroy = mountLanding(ref.current);
    return () => destroy();
  }, []);

  return <div ref={ref} className="cs-root" dangerouslySetInnerHTML={{ __html: markup }} />;
}
