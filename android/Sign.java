import java.io.FileInputStream;
import java.nio.file.*;
import java.security.*;
import java.util.Base64;

/** Signs a file with the app's own key: java Sign.java <keystore> <password file> <file>. Prints the signature. */
class Sign {
    public static void main(String[] a) throws Exception {
        char[] password = Files.readString(Path.of(a[1])).trim().toCharArray();
        KeyStore keys = KeyStore.getInstance("PKCS12");
        try (var in = new FileInputStream(a[0])) { keys.load(in, password); }
        Signature sign = Signature.getInstance("SHA256withRSA");
        sign.initSign((PrivateKey) keys.getKey("graphite", password));
        sign.update(Files.readAllBytes(Path.of(a[2])));
        System.out.print(Base64.getEncoder().encodeToString(sign.sign()));
    }
}
