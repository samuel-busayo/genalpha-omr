declare module 'react-quill-new';
declare module 'mammoth/mammoth.browser.js';
declare module '@vercel/blob';

declare module 'clsx' {
  export type ClassValue = any;
  export function clsx(...inputs: any[]): string;
  export default clsx;
}

declare module 'tailwind-merge' {
  export function twMerge(...classLists: any[]): string;
}

declare module '@supabase/supabase-js' {
  export function createClient(supabaseUrl: string, supabaseKey: string, options?: any): any;
  export type SupabaseClient = any;
}
