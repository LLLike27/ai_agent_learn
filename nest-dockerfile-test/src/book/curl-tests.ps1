$baseUrl = 'http://localhost:3006'
$bookId = 1

# Create a book
curl.exe -i -X POST "$baseUrl/book" `
  -H 'Content-Type: application/json' `
  -d '{}'

# Get all books
curl.exe -i -X GET "$baseUrl/book"

# Get one book
curl.exe -i -X GET "$baseUrl/book/$bookId"

# Update one book
curl.exe -i -X PATCH "$baseUrl/book/$bookId" `
  -H 'Content-Type: application/json' `
  -d '{}'

# Delete one book
curl.exe -i -X DELETE "$baseUrl/book/$bookId"
