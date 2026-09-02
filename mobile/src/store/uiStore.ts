import { create } from 'zustand';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title?: string;
  message: string;
  duration?: number;
}

interface UIState {
  isMenuOpen: boolean;
  toasts: ToastMessage[];
  modals: Record<string, boolean>;
  
  toggleMenu: (open?: boolean) => void;
  showToast: (toast: Omit<ToastMessage, 'id'>) => string;
  hideToast: (id: string) => void;
  showModal: (modalId: string) => void;
  hideModal: (modalId: string) => void;
  isModalOpen: (modalId: string) => boolean;
}

export const useUIStore = create<UIState>((set, get) => ({
  isMenuOpen: false,
  toasts: [],
  modals: {},

  toggleMenu: (open) => {
    set((state) => ({ isMenuOpen: open !== undefined ? open : !state.isMenuOpen }));
  },

  showToast: (toast) => {
    const id = Math.random().toString(36).substring(2, 9);
    const newToast = { ...toast, id };
    
    set((state) => ({ toasts: [...state.toasts, newToast] }));
    
    const duration = toast.duration ?? 4000;
    if (duration > 0) {
      setTimeout(() => {
        get().hideToast(id);
      }, duration);
    }
    
    return id;
  },

  hideToast: (id) => {
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
  },

  showModal: (modalId) => {
    set((state) => ({ modals: { ...state.modals, [modalId]: true } }));
  },

  hideModal: (modalId) => {
    set((state) => ({ modals: { ...state.modals, [modalId]: false } }));
  },

  isModalOpen: (modalId) => {
    return !!get().modals[modalId];
  },
}));
