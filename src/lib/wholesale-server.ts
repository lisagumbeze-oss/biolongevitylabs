import fs from 'fs';
import path from 'path';
import { supabase } from '@/lib/supabase';
import { getWholesaleConfig, type WholesaleConfig } from '@/lib/wholesale';

const SETTINGS_JSON = path.join(process.cwd(), 'src/data/settings.json');

function readSettingsLocal(): Record<string, unknown> {
    if (!fs.existsSync(SETTINGS_JSON)) return {};
    try {
        return JSON.parse(fs.readFileSync(SETTINGS_JSON, 'utf-8'));
    } catch {
        return {};
    }
}

export async function getServerStoreSettings(): Promise<Record<string, unknown>> {
    if (supabase) {
        try {
            const { data, error } = await supabase
                .from('site_settings')
                .select('config')
                .eq('id', 1)
                .single();
            if (!error && data?.config && typeof data.config === 'object') {
                return data.config as Record<string, unknown>;
            }
        } catch {
            // Fall back to local settings.json
        }
    }
    return readSettingsLocal();
}

export async function getServerWholesaleConfig(): Promise<WholesaleConfig> {
    const settings = await getServerStoreSettings();
    return getWholesaleConfig(settings as { wholesale?: Partial<WholesaleConfig> });
}
