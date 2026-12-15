/**
 * A Mermaid diagram (flowchart, sequence, state) drawn as SVG.
 *
 * The Mermaid library is large, so it is downloaded only when a page with a diagram is opened.
 * If it can't draw the diagram, the diagram's source is shown instead.
 */
import { useEffect, useId, useState } from 'react';

type MermaidApi = (typeof import('mermaid'))['default'];

let loading: Promise<MermaidApi> | undefined;

function loadMermaid(): Promise<MermaidApi> {
  loading ??= import('mermaid').then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      fontFamily: 'inherit',
      themeVariables: {
        darkMode: true,
        background: '#1c1917',
        primaryColor: '#292524',
        primaryBorderColor: '#f59e0b',
        primaryTextColor: '#f5f5f4',
        secondaryColor: '#44403c',
        tertiaryColor: '#1c1917',
        lineColor: '#a8a29e',
        edgeLabelBackground: '#292524',
        textColor: '#e7e5e4',
        noteBkgColor: '#451a03',
        noteTextColor: '#fde68a',
        actorBkg: '#292524',
        actorBorder: '#f59e0b',
        actorTextColor: '#f5f5f4',
        signalColor: '#d6d3d1',
        signalTextColor: '#e7e5e4',
        labelBoxBkgColor: '#292524',
        labelBoxBorderColor: '#78716c',
        labelTextColor: '#f5f5f4',
        loopTextColor: '#fcd34d',
        activationBkgColor: '#44403c',
        sequenceNumberColor: '#1c1917',
      },
    });
    return mermaid;
  });
  return loading;
}

type State = { kind: 'loading' } | { kind: 'ready'; svg: string } | { kind: 'failed' };

export function Mermaid({ code }: { code: string }) {
  // useId gives ":r1:"; Mermaid uses the id in CSS selectors, so only letters and digits.
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;
    loadMermaid()
      .then((mermaid) => mermaid.render(id, code))
      .then(
        ({ svg }) => {
          if (!cancelled) setState({ kind: 'ready', svg });
        },
        (error: unknown) => {
          // Usually a syntax error in the diagram (e.g. a ";" inside a label): say which.
          console.warn('Diagram could not be drawn; showing its source instead.', error);
          if (!cancelled) setState({ kind: 'failed' });
        },
      );
    return () => {
      cancelled = true;
    };
  }, [id, code]);

  return (
    <figure className="not-prose my-8 overflow-hidden rounded-xl border border-stone-700/70 bg-stone-950/60 shadow-lg shadow-black/20">
      <figcaption className="flex items-center gap-2 border-b border-stone-800 px-4 py-2 text-xs font-medium uppercase tracking-wider text-stone-500">
        <span aria-hidden="true" className="text-amber-400">
          ◆
        </span>
        Diagram
      </figcaption>
      {state.kind === 'ready' ? (
        <div
          className="overflow-x-auto p-4 [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full"
          // Our own diagram, drawn by Mermaid with securityLevel 'strict' (no scripts, no HTML labels).
          dangerouslySetInnerHTML={{ __html: state.svg }}
        />
      ) : state.kind === 'failed' ? (
        <pre className="overflow-x-auto p-4 text-sm text-stone-300">
          <code>{code}</code>
        </pre>
      ) : (
        <div className="flex h-48 items-center justify-center" aria-busy="true">
          <span className="animate-pulse text-sm text-stone-500">Drawing diagram…</span>
        </div>
      )}
    </figure>
  );
}
