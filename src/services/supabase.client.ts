import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import 'react-native-url-polyfill/auto';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export async function isSupabaseOnline(): Promise<boolean> {
  try {
    // Faz uma chamada mínima de diagnóstico
    const { error } = await supabase.from('').select('*').limit(0);

    // Se o erro for de conexão/rede ou serviço indisponível
    if (error && error.code === 'PGRST301') {
      return false;
    }

    // Se respondeu (mesmo com erro de tabela inexistente ou sem permissão), o servidor está ONLINE
    return true;
  } catch (err) {
    // Falha de rede (sem internet, timeout, DNS, etc.)
    console.log('Sem comunicação com o Supabase:', err);
    return false;
  }
}