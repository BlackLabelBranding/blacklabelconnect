import {createContext,useContext} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {supabase as productionClient,supabaseConfigError} from './supabase';
// The production context is never mounted inside the separate demo workspace.
// The abandoned separate-project configuration must not be enabled.
export type Backend={client:SupabaseClient|null;review:boolean;configError:string|null};
export const liveBackend:Backend={client:productionClient,review:false,configError:supabaseConfigError};
export const BackendContext=createContext<Backend>(liveBackend);
export function useBackend(){return useContext(BackendContext);}
