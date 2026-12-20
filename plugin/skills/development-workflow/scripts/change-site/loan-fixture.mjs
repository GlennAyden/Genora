// Synthetic, no framework runtime needed. Shared static scan regression.
export const loanExample={
  "app/api/loans/route.ts": "import { createLoan } from '../../../lib/loans';\n\nexport async function POST(request: Request) {\n  const {bookId} = await request.json();\n  if (!bookId) return Response.json({error:'Missing book'}, {status:400});\n  const loan = await createLoan(bookId);\n  return Response.json(loan);\n}\n",
  "app/books/page.tsx": "\"use client\";\nexport default function BooksPage() {\n  async function borrow() {\n    const response = await fetch('/api/loans', {\n      method: 'POST',\n      body: JSON.stringify({bookId: 7})\n    });\n    if (!response.ok) throw new Error('Not available');\n    return response.json();\n  }\n  return <button onClick={borrow}>Pinjam</button>;\n}\n",
  "lib/archive.ts": "export function createLoan(bookId: number) { return \"archived\"; }\n",
  "lib/client.ts": "import { PrismaClient } from '@prisma/client';\nexport const prisma = new PrismaClient();\n",
  "lib/loans.ts": "import { prisma } from './client';\nexport async function createLoan(bookId: number) {\n  return prisma.loan.create({data: {bookId}});\n}\n",
  "package.json": "{\"name\":\"library-demo\",\"private\":true,\"dependencies\":{\"next\":\"15.0.0\",\"react\":\"19.0.0\",\"@prisma/client\":\"6.0.0\"}}",
  "prisma/schema.prisma": "datasource db {\n  provider = \"postgresql\"\n  url = env(\"DATABASE_URL\")\n}\ngenerator client {\n  provider = \"prisma-client-js\"\n}\nmodel Book {\n  id Int @id\n  loans Loan[]\n}\nmodel Loan {\n  id Int @id @default(autoincrement())\n  bookId Int\n  book Book @relation(fields: [bookId], references: [id])\n}\n"
}
