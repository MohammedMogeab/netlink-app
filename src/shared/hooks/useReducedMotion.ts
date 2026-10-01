import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Honours the OS "Reduce Motion" setting (NFR-MOT-01).
 *
 * Low-RAM degradation (NFR-MOT-02) is applied separately at the animation
 * call site, since it is a device capability rather than a user preference.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (active) setReduced(v);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  return reduced;
}
