// Módulo Social: que tom e língua ficam pré-escolhidos em «Criar posts» depois de gravar um perfil.
//
// Os posts são criados com o perfil efetivo do negócio do seletor (perfil base da Agência +
// o que esse negócio personalizou). Gravar o perfil base devolve o efetivo do BASE, que não é o
// do negócio quando este tem tom ou língua próprios. Por isso, só se usa diretamente o perfil
// gravado quando é o mesmo perfil usado na criação; nos outros casos volta a ler-se o efetivo
// do negócio da criação.

export interface PostDefaults { tone?: string; language?: string }

export type DefaultsAfterSave =
  | { kind: "apply"; defaults: PostDefaults }
  | { kind: "refetch"; establishmentId: number | null };

export function defaultsAfterProfileSave(
  creationEstablishmentId: number | null,
  saved: { establishmentId: number | null; effective: PostDefaults },
): DefaultsAfterSave {
  if (saved.establishmentId === creationEstablishmentId) {
    return { kind: "apply", defaults: { tone: saved.effective.tone, language: saved.effective.language } };
  }
  return { kind: "refetch", establishmentId: creationEstablishmentId };
}
