// Adresse et clé publique de la base en ligne. Ces deux valeurs peuvent être
// visibles : ce sont les règles d'accès (supabase/migrations) qui protègent les données.
// Vides : Kaion fonctionne quand même, mais seulement sur cet appareil.
export const CLOUD_URL = import.meta.env?.VITE_SUPABASE_URL || '';
export const CLOUD_KEY = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY || '';
export const cloudReady = Boolean(CLOUD_URL && CLOUD_KEY);
export const BUCKET = 'musique';
