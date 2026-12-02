import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Image, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../context/AuthContext';
import { useBcvRate } from '../context/BcvRateContext';
import { APP } from '@/constants/theme';
import { useResponsive } from '@/hooks/useResponsive';

const COURTS = [
  { id: '1', name: 'La Cantera Soccer', location: 'Milagro Norte', price: 35, typeDisplay: 'Fútbol / Pádel', categories: ['Fútbol', 'Pádel'], image: require('../../assets/images/LaCantera.jpg') },
  { id: '2', name: 'La Caimanera', location: 'Complejo Deportivo', price: 30, typeDisplay: 'Fútbol', categories: ['Fútbol'], image: require('../../assets/images/LaCaimanera.jpg') },
  { id: '3', name: 'Padel Urbe', location: 'Universidad URBE', price: 0, isFree: true, typeDisplay: 'Pádel', categories: ['Pádel'], image: require('../../assets/images/PadelUrbe.jpg') }
];

const CATEGORIES = ['Todos', 'Fútbol', 'Pádel'];

const getFirstNameTwo = (fullName: string) => {
  if (!fullName) return 'Jugador';
  const names = fullName.split(' ');
  return names.slice(0, 2).join(' ');
};

export default function HomeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ welcome?: string }>();
  const { userProfile } = useAuth();
  const { formatPriceDual } = useBcvRate();
  const { screenPadding, listBottomPad, moderate, isCompact, footerStacked } = useResponsive();
  const [activeCategory, setActiveCategory] = useState('Todos');
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);

  useEffect(() => {
    if (params.welcome === '1') setShowWelcomeBanner(true);
  }, [params.welcome]);

  const filteredCourts = COURTS.filter(court => 
    activeCategory === 'Todos' ? true : court.categories.includes(activeCategory)
  );

  const handleCourtPress = (courtName: string) => {
    router.push({ pathname: "/modal", params: { name: courtName } });
  };

  const firstNameTwo = userProfile?.name ? getFirstNameTwo(userProfile.name) : 'Jugador';
  const avatarUri = userProfile?.avatar as string | undefined;

  const renderCourtCard = ({ item }: { item: typeof COURTS[0] }) => (
    <TouchableOpacity style={styles.card} activeOpacity={0.9} onPress={() => handleCourtPress(item.name)}>
      <View style={[styles.imageContainer, { height: moderate(170) }]}>
        <Image source={item.image} style={styles.cardImage} />
        <View style={styles.typeBadge}><Text style={styles.typeText}>{item.typeDisplay}</Text></View>
      </View>
      <View style={styles.cardInfo}>
        <Text style={styles.cardTitle}>{item.name}</Text>
        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={16} color={APP.textSub} />
          <Text style={styles.locationText}>{item.location}</Text>
        </View>
        <View style={[styles.bottomRow, footerStacked && styles.bottomRowStacked]}>
          {item.isFree ? (
            <Text style={[styles.priceText, isCompact && { fontSize: moderate(18) }]}>GRATIS</Text>
          ) : (
            <View style={styles.priceCol}>
              <Text style={[styles.priceText, isCompact && { fontSize: moderate(18) }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
                {formatPriceDual(item.price)}
              </Text>
              <Text style={styles.priceSubtext}>por turno</Text>
            </View>
          )}
          <TouchableOpacity
            style={[styles.reserveButton, (isCompact || footerStacked) && styles.reserveButtonFull]}
            onPress={() => handleCourtPress(item.name)}
          >
            <Text style={styles.reserveButtonText}>Reservar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />
      <View style={[styles.container, { paddingHorizontal: screenPadding }]}>
        {showWelcomeBanner ? (
          <View style={styles.welcomeBanner}>
            <Ionicons name="checkmark-circle" size={22} color={APP.accent} style={{ marginRight: 10 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.welcomeTitle}>¡Bienvenido!</Text>
              <Text style={styles.welcomeSub}>Explora canchas y reserva en segundos.</Text>
            </View>
            <TouchableOpacity
              onPress={() => setShowWelcomeBanner(false)}
              hitSlop={12}
              accessibilityLabel="Cerrar aviso"
            >
              <Ionicons name="close" size={22} color={APP.textMuted} />
            </TouchableOpacity>
          </View>
        ) : null}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Hola, {firstNameTwo}</Text>
            <Text style={[styles.subtitle, isCompact && { fontSize: moderate(22) }]}>¿Dónde jugamos hoy?</Text>
          </View>
          
          <TouchableOpacity style={styles.profileIcon} onPress={() => router.push('/(tabs)/profile')}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
            ) : (
              <Ionicons name="person-outline" size={24} color="white" />
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.filtersContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {CATEGORIES.map((category) => (
              <TouchableOpacity key={category} style={[styles.filterChip, activeCategory === category && styles.activeFilterChip]} onPress={() => setActiveCategory(category)}>
                <Text style={[styles.filterText, activeCategory === category && styles.activeFilterText]}>{category}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <FlatList
          data={filteredCourts}
          renderItem={renderCourtCard}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContainer, { paddingBottom: listBottomPad }]}
          showsVerticalScrollIndicator={false}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: APP.bg },
  container: { flex: 1, backgroundColor: APP.bg },
  welcomeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: APP.card,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: APP.border,
  },
  welcomeTitle: { color: APP.text, fontSize: 16, fontWeight: '700' },
  welcomeSub: { color: APP.textMuted, fontSize: 13, marginTop: 2 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, marginBottom: 20 },
  greeting: { color: APP.textSub, fontSize: 16, marginBottom: 4 },
  subtitle: { color: APP.text, fontSize: 24, fontWeight: 'bold' },
  profileIcon: { backgroundColor: APP.card, width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: '#333', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  filtersContainer: { marginBottom: 20 },
  filterChip: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 20, backgroundColor: APP.card, marginRight: 10, borderWidth: 1, borderColor: '#333' },
  activeFilterChip: { backgroundColor: APP.accent, borderColor: APP.accent },
  filterText: { color: APP.textSub, fontWeight: 'bold' },
  activeFilterText: { color: '#000' },
  listContainer: { paddingBottom: 24 },
  card: { backgroundColor: APP.card, borderRadius: 20, marginBottom: 25, overflow: 'hidden', borderWidth: 1, borderColor: APP.border },
  imageContainer: { width: '100%' },
  cardImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  typeBadge: { position: 'absolute', top: 15, left: 15, backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  typeText: { color: 'white', fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase' },
  cardInfo: { padding: 20 },
  cardTitle: { color: 'white', fontSize: 20, fontWeight: 'bold', marginBottom: 8, flexShrink: 1 },
  locationRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap' },
  locationText: { color: APP.textMuted, fontSize: 14, marginLeft: 6, flex: 1 },
  bottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  bottomRowStacked: { flexDirection: 'column', alignItems: 'stretch' },
  priceCol: { flex: 1, minWidth: 0 },
  priceText: { color: APP.accent, fontSize: 22, fontWeight: 'bold' },
  priceSubtext: { color: '#666', fontSize: 14 },
  reserveButton: { backgroundColor: APP.accent, paddingVertical: 10, paddingHorizontal: 20, borderRadius: 12, flexShrink: 0 },
  reserveButtonFull: { alignItems: 'center', marginTop: 4 },
  reserveButtonText: { color: 'black', fontSize: 14, fontWeight: 'bold' }
});
