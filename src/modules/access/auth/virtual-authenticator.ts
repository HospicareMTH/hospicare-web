import {
  createHash,
  generateKeyPairSync,
  type KeyObject,
  randomBytes,
  sign,
} from "node:crypto";

const FLAG_USER_PRESENT = 0x01;
const FLAG_USER_VERIFIED = 0x04;
const FLAG_ATTESTED_CREDENTIAL = 0x40;
const AAGUID_LENGTH = 16;
const CREDENTIAL_ID_LENGTH = 32;

function sha256(value: string | Buffer): Buffer {
  return createHash("sha256").update(value).digest();
}

function toUint16(value: number): Buffer {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16BE(value);
  return bytes;
}

function toUint32(value: number): Buffer {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
}

// Dispositivo ficticio según WebAuthn, independiente de Better Auth.
export class VirtualAuthenticator {
  readonly credentialId = randomBytes(CREDENTIAL_ID_LENGTH);
  private readonly privateKey: KeyObject;
  private readonly publicKey: KeyObject;
  private counter = 0;

  constructor(
    private readonly origin: string,
    private readonly isUserVerified = true,
  ) {
    const keys = generateKeyPairSync("ec", { namedCurve: "P-256" });
    this.privateKey = keys.privateKey;
    this.publicKey = keys.publicKey;
  }

  private encodePublicKey(): Buffer {
    const { x, y } = this.publicKey.export({ format: "jwk" });
    return Buffer.concat([
      Buffer.from("a5010203262001215820", "hex"),
      Buffer.from(x ?? "", "base64url"),
      Buffer.from("225820", "hex"),
      Buffer.from(y ?? "", "base64url"),
    ]);
  }

  private buildAuthenticatorData(attestedCredential?: Buffer): Buffer {
    const flags =
      FLAG_USER_PRESENT |
      (this.isUserVerified ? FLAG_USER_VERIFIED : 0) |
      (attestedCredential ? FLAG_ATTESTED_CREDENTIAL : 0);
    return Buffer.concat([
      sha256(new URL(this.origin).hostname),
      Buffer.from([flags]),
      toUint32(this.counter),
      attestedCredential ?? Buffer.alloc(0),
    ]);
  }

  private buildClientData(type: string, challenge: string): Buffer {
    return Buffer.from(
      JSON.stringify({ type, challenge, origin: this.origin }),
    );
  }

  private buildCredential(response: object) {
    const id = this.credentialId.toString("base64url");
    return { id, rawId: id, type: "public-key", response };
  }

  register(challenge: string) {
    const authenticatorData = this.buildAuthenticatorData(
      Buffer.concat([
        Buffer.alloc(AAGUID_LENGTH),
        toUint16(CREDENTIAL_ID_LENGTH),
        this.credentialId,
        this.encodePublicKey(),
      ]),
    );
    const attestationObject = Buffer.concat([
      Buffer.from(
        "a363666d74646e6f6e656761747453746d74a0686175746844617461",
        "hex",
      ),
      Buffer.from([0x59]),
      toUint16(authenticatorData.length),
      authenticatorData,
    ]);
    return this.buildCredential({
      clientDataJSON: this.buildClientData(
        "webauthn.create",
        challenge,
      ).toString("base64url"),
      attestationObject: attestationObject.toString("base64url"),
      transports: ["internal"],
    });
  }

  authenticate(challenge: string) {
    this.counter += 1;
    const authenticatorData = this.buildAuthenticatorData();
    const clientData = this.buildClientData("webauthn.get", challenge);
    const signature = sign(
      "sha256",
      Buffer.concat([authenticatorData, sha256(clientData)]),
      this.privateKey,
    );
    return this.buildCredential({
      clientDataJSON: clientData.toString("base64url"),
      authenticatorData: authenticatorData.toString("base64url"),
      signature: signature.toString("base64url"),
    });
  }
}
