// Where the build puts each font file of font-sources.ts, by the file's name. Only the worker loads
// this, and a file is fetched only when a diagram has a character it is for.
import monoCyrillic from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-cyrillic-400-normal.woff?url";
import monoCyrillicExtended from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-cyrillic-ext-400-normal.woff?url";
import monoLatin from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff?url";
import monoLatinExtended from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-ext-400-normal.woff?url";
import monoSymbols from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-symbols2-400-normal.woff?url";
import monoVietnamese from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-vietnamese-400-normal.woff?url";
import sansCyrillic from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-cyrillic-400-normal.woff?url";
import semiboldCyrillic from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-cyrillic-600-normal.woff?url";
import sansCyrillicExtended from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-cyrillic-ext-400-normal.woff?url";
import semiboldCyrillicExtended from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-cyrillic-ext-600-normal.woff?url";
import sansGreek from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-greek-400-normal.woff?url";
import semiboldGreek from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-greek-600-normal.woff?url";
import sansLatin from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff?url";
import semiboldLatin from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff?url";
import sansLatinExtended from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-ext-400-normal.woff?url";
import semiboldLatinExtended from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-ext-600-normal.woff?url";
import sansVietnamese from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-vietnamese-400-normal.woff?url";
import semiboldVietnamese from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-vietnamese-600-normal.woff?url";
import signs from "@fontsource/noto-sans-math/files/noto-sans-math-latin-400-normal.woff?url";

export const fontAddresses: Readonly<Record<string, string>> = {
  "ibm-plex-mono-cyrillic-400-normal": monoCyrillic,
  "ibm-plex-mono-cyrillic-ext-400-normal": monoCyrillicExtended,
  "ibm-plex-mono-latin-400-normal": monoLatin,
  "ibm-plex-mono-latin-ext-400-normal": monoLatinExtended,
  "ibm-plex-mono-symbols2-400-normal": monoSymbols,
  "ibm-plex-mono-vietnamese-400-normal": monoVietnamese,
  "ibm-plex-sans-cyrillic-400-normal": sansCyrillic,
  "ibm-plex-sans-cyrillic-600-normal": semiboldCyrillic,
  "ibm-plex-sans-cyrillic-ext-400-normal": sansCyrillicExtended,
  "ibm-plex-sans-cyrillic-ext-600-normal": semiboldCyrillicExtended,
  "ibm-plex-sans-greek-400-normal": sansGreek,
  "ibm-plex-sans-greek-600-normal": semiboldGreek,
  "ibm-plex-sans-latin-400-normal": sansLatin,
  "ibm-plex-sans-latin-600-normal": semiboldLatin,
  "ibm-plex-sans-latin-ext-400-normal": sansLatinExtended,
  "ibm-plex-sans-latin-ext-600-normal": semiboldLatinExtended,
  "ibm-plex-sans-vietnamese-400-normal": sansVietnamese,
  "ibm-plex-sans-vietnamese-600-normal": semiboldVietnamese,
  "noto-sans-math-latin-400-normal": signs,
};
