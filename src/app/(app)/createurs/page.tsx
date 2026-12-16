import { redirect } from "next/navigation";

// Créateurs UGC : l'onglet repris du QG (gigs, vidéos envoyées, fiches, avenant), dans la base de l'OS sophia.
export default function CreateursPage() {
  redirect("/pubs?onglet=createurs");
}
