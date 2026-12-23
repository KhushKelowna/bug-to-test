# Guard rejects my test for hard-coded data, but there isn't any

I'm writing a test that needs a list of 49 passing results, so I wrote:

    const statuses = Array(49).fill("passed");

The guard refuses the file and says "Hard-coded test data. Take values from src/data/ or the read
API". But this line doesn't type anything into a form. It only makes a list. I can't save the
file without writing a silly loop to get round it.

Typing a fixed value into a field on the page should of course still be blocked.
