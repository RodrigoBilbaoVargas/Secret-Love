/**
 * ==========================================================================
 * SECRET LOVE — Configuración Oficial de Firebase (Modular SDK v10+)
 * ==========================================================================
 * Servicios activos (Plan Spark Gratuito):
 *  - Cloud Firestore (colecciones: categorias, productos, configuracion/general)
 *  - Firebase Authentication (Email/Password para panel administrativo)
 *  - Sin Firebase Storage: fotografías comprimidas en cliente a Base64 (máx. 3 por prenda)
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

const firebaseConfig = {
  apiKey: 'AIzaSyCrAnAIR8a8Nbm_6qu6DlhHlQzahvSwdGU',
  authDomain: 'secret-love-e6a5a.firebaseapp.com',
  databaseURL: 'https://secret-love-e6a5a-default-rtdb.firebaseio.com',
  projectId: 'secret-love-e6a5a',
  storageBucket: 'secret-love-e6a5a.firebasestorage.app',
  messagingSenderId: '820076630731',
  appId: '1:820076630731:web:2e98be91c21a0b85c2814e'
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

export const COLLECTIONS = {
  CATEGORIAS: 'categorias',
  PRODUCTOS: 'productos',
  CONFIGURACION: 'configuracion',
  CONFIG_DOC_ID: 'general'
};

export const STORE_DEFAULTS = {
  eslogan_principal: 'Tu secreto mejor vestido',
  frase_secundaria: 'Sensualidad que nace de ti',
  mensaje_discrecion: 'Entregas 100% discretas y seguras',
  whatsapp_numero: ''
};

export const STORAGE_KEYS = {
  CART: 'secret_love_cart_v1'
};

export {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword
};
