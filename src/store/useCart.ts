import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { trackAddToCart } from '@/lib/analytics';
import { getWholesaleConfig, priceCartLines } from '@/lib/wholesale';
import { useSettings } from '@/store/useSettings';

export interface CartItem {
    id: string;
    name: string;
    price: number;
    quantity: number;
    image: string;
    category?: string;
    originalPrice?: number;
    isSale?: boolean;
    stockStatus?: string;
    selectedOptions?: { [key: string]: string };
    frequency?: 'one-time' | '30-days' | '60-days';
}

interface CartStore {
    items: CartItem[];
    _hasHydrated: boolean;
    isCartOpen: boolean;
    setHasHydrated: (state: boolean) => void;
    setIsCartOpen: (open: boolean) => void;
    addItem: (product: Omit<CartItem, 'quantity'>, quantity?: number) => void;
    addBulkItems: (entries: Array<{ product: Omit<CartItem, 'quantity'>; quantity: number }>) => void;
    removeItem: (id: string, selectedOptions?: { [key: string]: string }, frequency?: string) => void;
    updateQuantity: (id: string, quantity: number, selectedOptions?: { [key: string]: string }, frequency?: string) => void;
    clearCart: () => void;
    getTotal: () => number;
}

function mergeCartEntries(
    currentItems: CartItem[],
    entries: Array<{ product: Omit<CartItem, 'quantity'>; quantity: number }>
): { nextItems: CartItem[]; mergedItems: Array<{ item: CartItem; addedQty: number }> } {
    const nextItems = [...currentItems];
    const mergedItems: Array<{ item: CartItem; addedQty: number }> = [];

    for (const entry of entries) {
        const safeQty = Math.max(1, Math.floor(entry.quantity || 1));
        const freq = entry.product.frequency || 'one-time';
        const existingIndex = nextItems.findIndex(
            (item) =>
                item.id === entry.product.id &&
                JSON.stringify(item.selectedOptions ?? {}) ===
                    JSON.stringify(entry.product.selectedOptions ?? {}) &&
                (item.frequency || 'one-time') === freq
        );

        if (existingIndex >= 0) {
            const merged: CartItem = {
                ...nextItems[existingIndex],
                ...entry.product,
                quantity: nextItems[existingIndex].quantity + safeQty,
            };
            nextItems[existingIndex] = merged;
            mergedItems.push({ item: merged, addedQty: safeQty });
        } else {
            const created: CartItem = { ...entry.product, quantity: safeQty };
            nextItems.push(created);
            mergedItems.push({ item: created, addedQty: safeQty });
        }
    }

    return { nextItems, mergedItems };
}

export const useCart = create<CartStore>()(
    persist(
        (set, get) => ({
            items: [],
            _hasHydrated: false,
            isCartOpen: false,
            setHasHydrated: (state) => set({ _hasHydrated: state }),
            setIsCartOpen: (open) => set({ isCartOpen: open }),

            addItem: (product, quantity = 1) => {
                const { nextItems, mergedItems } = mergeCartEntries(get().items, [
                    { product, quantity },
                ]);
                set({ items: nextItems });
                for (const entry of mergedItems) {
                    trackAddToCart(entry.item, entry.addedQty);
                }
            },

            addBulkItems: (entries) => {
                if (!entries.length) return;
                const { nextItems, mergedItems } = mergeCartEntries(get().items, entries);
                set({ items: nextItems });
                for (const entry of mergedItems) {
                    trackAddToCart(entry.item, entry.addedQty);
                }
            },

            removeItem: (id, selectedOptions, frequency) => {
                set({
                    items: get().items.filter((item) => {
                        if (item.id !== id) return true;

                        const itemFreq = item.frequency || 'one-time';
                        const targetFreq = frequency || 'one-time';

                        if (selectedOptions !== undefined || frequency !== undefined) {
                            const optionsMatch =
                                JSON.stringify(item.selectedOptions ?? {}) ===
                                JSON.stringify(selectedOptions ?? {});
                            const freqMatch = itemFreq === targetFreq;
                            return !(optionsMatch && freqMatch);
                        }
                        return false;
                    }),
                });
            },

            updateQuantity: (id, quantity, selectedOptions, frequency) => {
                set({
                    items: get().items.map((item) => {
                        if (item.id !== id) return item;

                        const itemFreq = item.frequency || 'one-time';
                        const targetFreq = frequency || 'one-time';

                        if (selectedOptions !== undefined || frequency !== undefined) {
                            const optionsMatch =
                                JSON.stringify(item.selectedOptions ?? {}) ===
                                JSON.stringify(selectedOptions ?? {});
                            const freqMatch = itemFreq === targetFreq;
                            if (!optionsMatch || !freqMatch) return item;
                        }
                        return { ...item, quantity: Math.max(1, Math.floor(quantity || 1)) };
                    }),
                });
            },

            clearCart: () => set({ items: [] }),

            getTotal: () => {
                const cfg = getWholesaleConfig(useSettings.getState().settings);
                return priceCartLines(get().items, cfg).subtotal;
            },
        }),
        {
            name: 'biolongevity-cart-v2',
            storage: createJSONStorage(() => localStorage),
            onRehydrateStorage: () => (state) => {
                if (state) {
                    state.setHasHydrated(true);
                }
            },
            partialize: (state) => ({ items: state.items }),
        }
    )
);
