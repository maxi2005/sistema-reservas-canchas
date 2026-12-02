import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Paleta de colores de SportBook
const COLORS = {
  bg: '#121212',
  card: '#1C1C1E',
  border: '#2A2A2C',
  accent: '#00E676', // Verde Neón
  textMain: 'white',
  textSub: '#888',
};

// 1. Función para generar los próximos 14 días automáticamente
const generateDays = (numDays: number) => {
  const days = [];
  const date = new Date();
  const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  for (let i = 0; i < numDays; i++) {
    const currentDate = new Date(date);
    currentDate.setDate(date.getDate() + i);
    days.push({
      id: currentDate.toISOString(), // Usamos la fecha completa como ID único
      dayName: i === 0 ? 'Hoy' : i === 1 ? 'Mañ' : dayNames[currentDate.getDay()],
      dayNumber: currentDate.getDate(),
      month: monthNames[currentDate.getMonth()],
      fullDate: currentDate,
    });
  }
  return days;
};

export default function DateSelector() {
  const [days] = useState(generateDays(14)); // Generamos 2 semanas de tira rápida
  const [selectedDate, setSelectedDate] = useState(days[0].id); // Por defecto "Hoy"
  const [isCalendarVisible, setCalendarVisible] = useState(false); // Para el modal del mes

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>¿Cuándo quieres jugar?</Text>
      
      <View style={styles.selectorRow}>
        
        {/* 2. Botón Fijo del Calendario Completo a la izquierda */}
        <TouchableOpacity 
          style={styles.calendarButton} 
          onPress={() => setCalendarVisible(true)}
          activeOpacity={0.7}
        >
          <Ionicons name="calendar-outline" size={24} color={COLORS.accent} />
          <Text style={styles.calendarButtonText}>Mes</Text>
        </TouchableOpacity>

        {/* 3. Tira horizontal de días rápidos */}
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          contentContainerStyle={styles.scrollContent}
        >
          {days.map((item) => {
            const isSelected = selectedDate === item.id;
            return (
              <TouchableOpacity 
                key={item.id} 
                style={[styles.dayCard, isSelected && styles.dayCardSelected]}
                onPress={() => setSelectedDate(item.id)}
                activeOpacity={0.8}
              >
                <Text style={[styles.dayName, isSelected && styles.textSelected]}>
                  {item.dayName}
                </Text>
                <Text style={[styles.dayNumber, isSelected && styles.textSelected]}>
                  {item.dayNumber}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* 4. Modal para el Calendario Completo (Vista previa) */}
      <Modal visible={isCalendarVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Seleccionar fecha</Text>
              <TouchableOpacity onPress={() => setCalendarVisible(false)}>
                <Ionicons name="close" size={28} color={COLORS.textMain} />
              </TouchableOpacity>
            </View>
            
            <View style={styles.placeholderCalendar}>
              <Ionicons name="construct-outline" size={40} color={COLORS.accent} style={{marginBottom: 10}} />
              <Text style={styles.placeholderText}>
                Aquí instalaremos la librería react-native-calendars para ver el mes completo.
              </Text>
            </View>

          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginVertical: 20 },
  sectionTitle: { color: COLORS.textMain, fontSize: 18, fontWeight: 'bold', marginBottom: 15, paddingHorizontal: 20 },
  selectorRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 20 },
  
  // Estilos del Botón de Calendario Fijo
  calendarButton: { backgroundColor: COLORS.card, width: 65, height: 75, borderRadius: 16, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border, marginRight: 15 },
  calendarButtonText: { color: COLORS.accent, fontSize: 12, fontWeight: '600', marginTop: 4 },
  
  // Estilos de la Tira de Días
  scrollContent: { paddingRight: 40 }, // Espacio extra al final para que no quede pegado al borde
  dayCard: { backgroundColor: COLORS.card, width: 60, height: 75, borderRadius: 16, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border, marginRight: 10 },
  dayCardSelected: { backgroundColor: COLORS.accent, borderColor: COLORS.accent, shadowColor: COLORS.accent, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 5 },
  dayName: { color: COLORS.textSub, fontSize: 12, fontWeight: '500', marginBottom: 4 },
  dayNumber: { color: COLORS.textMain, fontSize: 20, fontWeight: 'bold' },
  textSelected: { color: 'black' }, // El texto cambia a negro cuando el fondo es verde neón

  // Estilos del Modal (Calendario Completo)
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: COLORS.bg, borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25, minHeight: 400, borderWidth: 1, borderColor: COLORS.border },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 30 },
  modalTitle: { color: COLORS.textMain, fontSize: 20, fontWeight: 'bold' },
  placeholderCalendar: { alignItems: 'center', justifyContent: 'center', flex: 1, paddingHorizontal: 20 },
  placeholderText: { color: COLORS.textSub, textAlign: 'center', fontSize: 14, lineHeight: 22 }
});