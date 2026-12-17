"""Écrit les parcours filmés d'Artura pour une langue, et la liste à suivre.

Usage : python3 parcours.py <graine> <dossier>
Écrit les fichiers Maestro dans <dossier> et affiche une ligne par parcours :
n<TAB>nom<TAB>arguments de lancement en plus<TAB>fichier
Chaque parcours contient le repère « zzz_debut » : la vidéo commence 1 s avant.
Les gestes sont des positions à l'écran, pour marcher dans toutes les langues.
La graine (numéro de semaine) change les œuvres et les recherches d'une semaine à l'autre ;
l'ordre du fil change déjà à chaque lancement.
"""
import os
import sys

graine = int(sys.argv[1])
dossier = sys.argv[2]
os.makedirs(dossier, exist_ok=True)

TETE = "appId: com.vikstudios.artura\n---\n"
DEBUT = """- waitForAnimationToEnd:
    timeout: 4000
- extendedWaitUntil:
    visible: "zzz_debut"
    timeout: 300
    optional: true
"""


def pause(ms):
    return f"""- extendedWaitUntil:
    visible: "zzz_pause"
    timeout: {ms}
    optional: true
"""


def toucher(point, ms=1800):
    return f"""- tapOn:
    point: "{point}"
""" + pause(ms)


def glisser(debut, fin, duree=420, ms=1500):
    return f"""- swipe:
    start: "{debut}"
    end: "{fin}"
    duration: {duree}
""" + pause(ms)


def descendre(k):
    """Descend de k œuvres dans le fil, avant le repère (hors de la vidéo)."""
    return "".join("""- swipe:
    start: "50%,80%"
    end: "50%,25%"
    duration: 400
- waitForAnimationToEnd:
    timeout: 1500
""" for _ in range(k))


def lecon(touches=6):
    """« Découvrir l'histoire » puis la leçon, bloc par bloc (les blocs interactifs zooment dans le tableau)."""
    return toucher("50%,74%", 2500) + "".join(toucher("50%,91%", 2200) for _ in range(touches)) + glisser("50%,70%", "50%,35%", 900)


MARQUE = """- extendedWaitUntil:
    visible: "zzz_debut"
    timeout: 300
    optional: true
"""


def cours(k, touches=6):
    return TETE + "- waitForAnimationToEnd:\n    timeout: 4000\n" + descendre(k) + MARQUE + pause(1500) + lecon(touches)


ARTISTES = ["Van Gogh", "Klimt", "Monet", "Vermeer", "Hokusai", "Vinci", "Rembrandt", "Matisse", "Manet", "Michel"]


def recherche(terme):
    # Onglet Explorer : le champ de recherche en haut, puis le premier résultat.
    return TETE + DEBUT + pause(1000) + toucher("50%,15%", 900) + f"""- inputText: "{terme}"
""" + pause(1800) + toucher("50%,31%", 2500) + lecon(5)


def test_flash():
    # Les cartes « je connais / je ne connais pas » de l'accueil : on en fait glisser à droite et à gauche.
    gestes = ""
    for i in range(7):
        fin = "92%,48%" if (i + graine) % 3 else "8%,48%"
        gestes += glisser("50%,48%", fin, 350, 1500)
    return TETE + DEBUT + pause(1500) + gestes


def widget():
    # L'écran du widget : écran verrouillé, puis « Et sur l'écran d'accueil ? ».
    return TETE + DEBUT + pause(3500) + toucher("50%,91%", 5500)


def explorer():
    return TETE + DEBUT + pause(1500) + glisser("50%,80%", "50%,45%", 900, 2000) + glisser("50%,80%", "50%,45%", 900, 2000) + glisser("50%,40%", "50%,85%", 900, 1500)


k1 = 1 + graine % 6
k2 = 7 + graine % 6
k3 = 13 + graine % 5
terme = ARTISTES[graine % len(ARTISTES)]
terme2 = ARTISTES[(graine + 5) % len(ARTISTES)]

PROFIL = "-demoProfile YES"
parcours = [
    (1, "oeuvre-du-jour", PROFIL, "cours-0.yaml", cours(0)),
    (2, "fil", PROFIL, None, None),
    (3, "lecon", PROFIL, f"cours-{k1}.yaml", cours(k1)),
    (4, "lecon", PROFIL, f"cours-{k2}.yaml", cours(k2, 8)),
    (5, "zoom", PROFIL, f"cours-{k3}.yaml", cours(k3, 9)),
    (6, "recherche", f"{PROFIL} -appTab explore", "recherche-1.yaml", recherche(terme)),
    (7, "recherche", f"{PROFIL} -appTab explore", "recherche-2.yaml", recherche(terme2)),
    (8, "test-flash", "-onbStep flashTest", "test-flash.yaml", test_flash()),
    (9, "widget", "-onbStep widget", "widget.yaml", widget()),
    (10, "explorer", f"{PROFIL} -appTab explore", "explorer.yaml", explorer()),
]

for n, nom, args, fichier, contenu in parcours:
    if contenu is None:
        chemin = ".github/maestro/artura-fil.yaml"
        base = open(chemin).read()
        tete, sep, corps = base.partition("---\n")
        chemin = os.path.join(dossier, "fil.yaml")
        attente = "- waitForAnimationToEnd:\n    timeout: 4000\n"
        open(chemin, "w").write(tete + sep + corps.replace(attente, attente + MARQUE, 1))
    else:
        chemin = os.path.join(dossier, fichier)
        open(chemin, "w").write(contenu)
    print(f"{n}\t{nom}\t{args}\t{chemin}")
