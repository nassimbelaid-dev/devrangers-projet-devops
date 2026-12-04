import { Suspense } from "react"

import type { LocaleType } from "@/types"
import type { Metadata } from "next"

import { getDictionary } from "@/lib/get-dictionary"

import { SignInForm } from "@/components/auth/sign-in-form"

export const metadata: Metadata = {
  title: "Connexion",
}

export default async function SignInPage({
  params,
}: {
  params: Promise<{ lang: LocaleType }>
}) {
  const { lang } = await params
  const dictionary = await getDictionary(lang)
  return (
    <Suspense>
      <SignInForm dictionary={dictionary} locale={lang} />
    </Suspense>
  )
}
