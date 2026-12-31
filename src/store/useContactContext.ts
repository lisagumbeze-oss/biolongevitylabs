import { create } from "zustand";
import type { CompactLineItem } from "@/lib/contact-channels";

export interface ActiveProductContact {
  productId: string;
  productName: string;
  category?: string;
  variant?: string;
  qty: number;
}

export interface ActiveWholesaleContact {
  items: CompactLineItem[];
  category?: string;
}

interface ContactContextState {
  activeProduct: ActiveProductContact | null;
  activeWholesale: ActiveWholesaleContact | null;
  activeOrderToken: string | null;
  overlayCount: number;
  setActiveProduct: (product: ActiveProductContact | null) => void;
  setActiveWholesale: (wholesale: ActiveWholesaleContact | null) => void;
  setActiveOrderToken: (token: string | null) => void;
  pushOverlay: () => void;
  popOverlay: () => void;
}

export const useContactContext = create<ContactContextState>((set) => ({
  activeProduct: null,
  activeWholesale: null,
  activeOrderToken: null,
  overlayCount: 0,
  setActiveProduct: (activeProduct) => set({ activeProduct }),
  setActiveWholesale: (activeWholesale) => set({ activeWholesale }),
  setActiveOrderToken: (activeOrderToken) => set({ activeOrderToken }),
  pushOverlay: () => set((state) => ({ overlayCount: state.overlayCount + 1 })),
  popOverlay: () =>
    set((state) => ({ overlayCount: Math.max(0, state.overlayCount - 1) })),
}));
