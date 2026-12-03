import type { Metadata } from "next";
import "@fontsource/open-sauce-sans/500.css";
import "@fontsource/open-sauce-sans/600.css";
import "@fontsource/open-sauce-sans/700.css";
import { Landing } from "@/components/landing/Landing";

export const metadata: Metadata = {
  title: "PlugStudy : apprends à ton rythme",
  description: "PlugStudy lit tes cours, classe les notions par importance et te dit quoi réviser en premier.",
};

export default function WelcomePage() {
  return <Landing />;
}
