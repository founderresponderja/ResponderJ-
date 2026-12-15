// Clerk falso, só para a verificação de acessibilidade dos ecrãs com sessão iniciada.
import React from 'react';
const user = { id: 'user_1', firstName: 'Ana', fullName: 'Ana Ribeiro', primaryEmailAddress: { emailAddress: 'ana@exemplo.pt' }, emailAddresses: [{ emailAddress: 'ana@exemplo.pt' }], imageUrl: '' };
// Funções fixas, como no Clerk verdadeiro: um getToken novo a cada desenho fazia o useSubscription
// pedir /api/billing/me sem parar (~2500 pedidos/s no ecrã de teste; visto na revisão do #166).
const getToken = async () => 'tok';
const signOut = async () => {};
const auth = { isLoaded: true, isSignedIn: true, userId: 'user_1', getToken, signOut };
export const useAuth = () => auth;
const userState = { isLoaded: true, isSignedIn: true, user };
export const useUser = () => userState;
const clerk = { signOut, openUserProfile: () => {}, user };
export const useClerk = () => clerk;
export const ClerkProvider = ({ children }: any) => <>{children}</>;
export const SignIn = () => null;
export const SignUp = () => null;
export const SignedIn = ({ children }: any) => <>{children}</>;
export const SignedOut = () => null;
export const UserButton = () => null;
