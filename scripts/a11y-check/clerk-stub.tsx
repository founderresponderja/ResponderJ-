// Clerk falso, só para a verificação de acessibilidade dos ecrãs com sessão iniciada.
import React from 'react';
const user = { id: 'user_1', firstName: 'Ana', fullName: 'Ana Ribeiro', primaryEmailAddress: { emailAddress: 'ana@exemplo.pt' }, emailAddresses: [{ emailAddress: 'ana@exemplo.pt' }], imageUrl: '' };
export const useAuth = () => ({ isLoaded: true, isSignedIn: true, userId: 'user_1', getToken: async () => 'tok', signOut: async () => {} });
export const useUser = () => ({ isLoaded: true, isSignedIn: true, user });
export const useClerk = () => ({ signOut: async () => {}, openUserProfile: () => {}, user });
export const ClerkProvider = ({ children }: any) => <>{children}</>;
export const SignIn = () => null;
export const SignUp = () => null;
export const SignedIn = ({ children }: any) => <>{children}</>;
export const SignedOut = () => null;
export const UserButton = () => null;
