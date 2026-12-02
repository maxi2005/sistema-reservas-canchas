import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useBcvRate } from '../context/BcvRateContext';
import { bcvSourceLabel } from '../lib/bcvRate';
import { APP } from '@/constants/theme';

type Props = {
  compact?: boolean;
};

export function BcvRateBanner({ compact }: Props) {
  const { rate, loading, isRefreshing, lastUpdated, usingFallback, source, refresh, formatBs } =
    useBcvRate();

  const timeLabel =
    lastUpdated &&
    lastUpdated.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <View style={styles.left}>
        <Ionicons name="trending-up-outline" size={18} color={APP.accent} />
        <View style={styles.textCol}>
          <Text style={styles.title}>Tasa BCV</Text>
          {loading ? (
            <ActivityIndicator size="small" color={APP.accent} style={{ alignSelf: 'flex-start' }} />
          ) : (
            <Text style={styles.rate}>{formatBs(rate)} / USD</Text>
          )}
          {!loading && timeLabel ? (
            <Text style={styles.meta}>
              {bcvSourceLabel(source, usingFallback)} · {timeLabel}
              {isRefreshing ? ' · actualizando…' : ''}
            </Text>
          ) : null}
        </View>
      </View>
      <TouchableOpacity
        style={styles.refreshBtn}
        onPress={() => void refresh()}
        disabled={isRefreshing}
        hitSlop={8}
        accessibilityLabel="Actualizar tasa BCV"
      >
        <Ionicons name="refresh" size={20} color={APP.accent} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: APP.card,
    borderWidth: 1,
    borderColor: APP.border,
  },
  wrapCompact: { marginHorizontal: 0, marginBottom: 10 },
  left: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 10 },
  textCol: { flex: 1 },
  title: { color: APP.textSub, fontSize: 11, fontWeight: '600', textTransform: 'uppercase' },
  rate: { color: APP.text, fontSize: 16, fontWeight: '700', marginTop: 2 },
  meta: { color: '#666', fontSize: 11, marginTop: 2 },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: APP.accentMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
