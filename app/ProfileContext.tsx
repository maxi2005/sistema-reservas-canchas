import React, { createContext, useState, useContext, ReactNode } from 'react';

// 1. Actualizamos la estructura: Agregamos 'avatar' opcional
interface Profile {
  name: string;
  cedula: string;
  phone: string;
  email: string;
  avatar?: string | null; // <-- URI de la imagen local
}

interface ProfileContextType {
  profile: Profile | null;
  // EL CAMBIO ESTÁ AQUÍ: Ahora le permitimos recibir 'null'
  setProfile: (profile: Profile | null) => void; 
  clearProfile: () => void;
}

const ProfileContext = createContext<ProfileContextType | undefined>(undefined);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfileState] = useState<Profile | null>(null);

  // EL CAMBIO ESTÁ AQUÍ: Ahora la función acepta 'null'
  const setProfile = (newProfile: Profile | null) => {
    setProfileState(newProfile);
  };

  const clearProfile = () => {
    setProfileState(null);
  };

  return (
    <ProfileContext.Provider value={{ profile, setProfile, clearProfile }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error('useProfile debe usarse dentro de un ProfileProvider');
  }
  return context;
}