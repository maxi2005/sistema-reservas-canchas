import { View, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AUTH } from '@/constants/authTheme';

type Props = { compact?: boolean };

const DIM = {
  full: { outer: 128, inner: 110, ball: 48, racket: 40, gap: 6 },
  compact: { outer: 100, inner: 86, ball: 38, racket: 32, gap: 4 },
};

/**
 * Logo circular: un balón de fútbol + una pala (icono pádel / tenis).
 */
export function AuthLogoMark({ compact }: Props) {
  const d = compact ? DIM.compact : DIM.full;
  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.outer,
          {
            width: d.outer,
            height: d.outer,
            borderRadius: d.outer / 2,
          },
        ]}
      >
        <View
          style={[
            styles.inner,
            {
              width: d.inner,
              height: d.inner,
              borderRadius: d.inner / 2,
            },
          ]}
        >
          <View style={styles.row}>
            <MaterialCommunityIcons name="soccer" size={d.ball} color={AUTH.accent} />
            <MaterialCommunityIcons
              name="tennis"
              size={d.racket}
              color={AUTH.accent}
              style={[styles.racketTilt, { marginLeft: d.gap }]}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  outer: {
    borderWidth: 2,
    borderColor: AUTH.accent,
    backgroundColor: '#0A0A0A',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: AUTH.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 28,
    elevation: 24,
  },
  inner: {
    backgroundColor: AUTH.bg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  racketTilt: {
    transform: [{ rotate: '-14deg' }],
  },
});
