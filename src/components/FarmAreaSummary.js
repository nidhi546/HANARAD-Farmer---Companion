/**
 * FarmAreaSummary — area/perimeter card for a detected farm.
 * All numbers come from computeFarmMetrics() (Turf geodesic area), never hardcoded.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { formatNumber } from '../utils/farmGeometryUtils';
import { BOUNDARY_SOURCE } from '../services/farmBoundaryService';

const BADGE = {
  [BOUNDARY_SOURCE.DEMO]:   { text: 'DEMO BOUNDARY',        bg: '#FEF3C7', fg: '#92400E' },
  [BOUNDARY_SOURCE.OSM]:    { text: 'OPENSTREETMAP · APPROX', bg: '#E0F2FE', fg: '#075985' },
  [BOUNDARY_SOURCE.PARCEL]: { text: 'VERIFIED PARCEL',      bg: '#DCFCE7', fg: '#166534' },
  [BOUNDARY_SOURCE.MANUAL]: { text: 'MANUAL / EDITED',      bg: '#F3F4F6', fg: '#374151' },
};

export default function FarmAreaSummary({ metrics, source, edited }) {
  if (!metrics) return null;
  const badge = BADGE[edited && source !== BOUNDARY_SOURCE.DEMO ? BOUNDARY_SOURCE.MANUAL : source];
  return (
    <View style={styles.wrap}>
      {badge && (
        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
          <Text style={[styles.badgeTxt, { color: badge.fg }]}>
            {badge.text}{edited && source === BOUNDARY_SOURCE.DEMO ? ' · EDITED' : ''}
          </Text>
        </View>
      )}
      <View style={styles.row}>
        <View style={styles.cell}>
          <Text style={styles.big}>{formatNumber(metrics.acres, 2)}</Text>
          <Text style={styles.lbl}>ACRES</Text>
        </View>
        <View style={styles.div} />
        <View style={styles.cell}>
          <Text style={styles.big}>{formatNumber(metrics.hectares, 2)}</Text>
          <Text style={styles.lbl}>HECTARES</Text>
        </View>
        <View style={styles.div} />
        <View style={styles.cell}>
          <Text style={styles.big}>{formatNumber(metrics.sqm, 0)}</Text>
          <Text style={styles.lbl}>SQ METRES</Text>
        </View>
      </View>
      <Text style={styles.perim}>Perimeter: {formatNumber(metrics.perimeterM, 0)} m</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap:     { gap: 8 },
  badge:    { alignSelf: 'center', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3 },
  badgeTxt: { fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  row:      { flexDirection: 'row', alignItems: 'center' },
  cell:     { flex: 1, alignItems: 'center' },
  big:      { fontSize: 24, fontWeight: '900', color: '#059669' },
  lbl:      { fontSize: 10, fontWeight: '900', color: '#6B7280', letterSpacing: 1.2, marginTop: 2 },
  div:      { width: 1, height: 44, backgroundColor: '#E5E7EB' },
  perim:    { textAlign: 'center', fontSize: 13, fontWeight: '700', color: '#065F46' },
});
