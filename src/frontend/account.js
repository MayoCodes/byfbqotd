import {useEffect,useState} from 'react';
import * as store from '../../assets/account-store.js';
export function useAccount(){const [value,setValue]=useState(store.getAccount);useEffect(()=>{const off=store.subscribeAccount(setValue);store.startAccount().catch(()=>{});return off;},[]);return value;}
export {store};
