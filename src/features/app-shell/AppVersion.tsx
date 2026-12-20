import { useEffect, useState } from 'react';
import { isNativeApp } from '../../shared/lib/platform.ts';
import { getAppVersion } from '../../shared/native/index.ts';

/**
 * The Android app's version (GitHub issue #75), e.g. "v1.0.57", so a player can tell which
 * build they have when reporting a problem. Nothing on the website.
 */
export function AppVersion() {
  const [version, setVersion] = useState<string>();
  useEffect(() => {
    if (!isNativeApp()) return;
    let cancelled = false;
    void getAppVersion().then((v) => {
      if (!cancelled) setVersion(v);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (!version) return null;
  return (
    <span className="text-xs text-stone-400" title="App version">
      v{version}
    </span>
  );
}
