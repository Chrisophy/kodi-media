import brut.androlib.src.SmaliDecoder;
import brut.androlib.src.SmaliBuilder;
import brut.directory.ExtFile;
import com.android.tools.smali.dexlib2.Opcodes;
import com.android.tools.smali.dexlib2.writer.builder.DexBuilder;
import com.android.tools.smali.dexlib2.writer.io.FileDataStore;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.stream.*;
import java.util.zip.*;
public class Dx {
  public static void main(String[] a) throws Exception {
    if (a[0].equals("dis")) {
      File zf = new File(a[1] + ".zip");
      try (ZipOutputStream z = new ZipOutputStream(new FileOutputStream(zf))) {
        z.putNextEntry(new ZipEntry("classes.dex"));
        z.write(Files.readAllBytes(Paths.get(a[1])));
        z.closeEntry();
      }
      SmaliDecoder.decode(zf, new File(a[2]), "classes.dex", false, 24);
    } else {
      File dir = new File(a[1]);
      File out = new File(a[2]);
      DexBuilder db = new DexBuilder(new Opcodes(24, 0));
      SmaliBuilder sb = new SmaliBuilder(new ExtFile(dir), out, 24);
      List<String> files;
      try (Stream<Path> s = Files.walk(dir.toPath())) {
        files = s.filter(p -> p.toString().endsWith(".smali")).map(p -> dir.toPath().relativize(p).toString()).collect(Collectors.toList());
      }
      for (String f : files) sb.buildFile(f, db);
      db.writeTo(new FileDataStore(out));
      System.out.println("Klassen: " + files.size());
    }
  }
}
