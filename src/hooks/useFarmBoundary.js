/**
 * useFarmBoundary — "Draw My Farm" flow: GPS fix → boundary detection.
 *
 * run() resolves to one of:
 *   { ok: true,  position, gpsFallback, detection }   // detection from farmBoundaryService
 *   { ok: false, error: 'permission' | 'disabled' | 'timeout' | 'unavailable', message }
 * It never throws, so a missing GPS can't crash the screen.
 */
import { useState, useCallback, useRef } from 'react';
import * as Location from 'expo-location';
import { detectFarmBoundary } from '../services/farmBoundaryService';

const GPS_TIMEOUT_MS = 15000;

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(v => { clearTimeout(t); resolve(v); },
                 e => { clearTimeout(t); reject(e); });
  });
}

/** Acquire the current GPS position with explicit failure reasons. */
export async function getCurrentGpsPosition() {
  try {
    const enabled = await Location.hasServicesEnabledAsync();
    if (!enabled) {
      return { ok: false, error: 'disabled', message: 'GPS is turned off. Enable Location Services and try again.' };
    }
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') {
      return { ok: false, error: 'permission', message: 'Location permission was denied.' };
    }
    const pos = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      GPS_TIMEOUT_MS,
    );
    return {
      ok: true,
      position: {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
      },
    };
  } catch (e) {
    if (e?.message === 'timeout') {
      return { ok: false, error: 'timeout', message: 'Could not get a GPS fix in time. Move to open sky and try again.' };
    }
    return { ok: false, error: 'unavailable', message: 'Your location is currently unavailable.' };
  }
}

export default function useFarmBoundary() {
  const [busy, setBusy]         = useState(false);
  const [progress, setProgress] = useState('');
  const runId = useRef(0);

  /**
   * @param {{latitude:number, longitude:number}|null} fallbackLocation
   *   Used only when GPS fails AND the caller passes `useFallback: true`.
   */
  const run = useCallback(async ({ fallbackLocation = null, useFallback = false } = {}) => {
    const id = ++runId.current;
    setBusy(true);
    try {
      let position;
      let gpsFallback = false;

      if (useFallback && fallbackLocation) {
        position = fallbackLocation;
        gpsFallback = true;
      } else {
        setProgress('Getting your GPS location…');
        const gps = await getCurrentGpsPosition();
        if (!gps.ok) return gps;
        position = gps.position;
      }

      setProgress('Searching for your farm boundary…');
      const detection = await detectFarmBoundary(position.latitude, position.longitude);
      if (id !== runId.current) return { ok: false, error: 'cancelled', message: 'Cancelled' };
      return { ok: true, position, gpsFallback, detection };
    } finally {
      setBusy(false);
      setProgress('');
    }
  }, []);

  const cancel = useCallback(() => { runId.current++; setBusy(false); setProgress(''); }, []);

  return { busy, progress, run, cancel };
}
