const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseKey) {
    console.error('Missing Supabase credentials')
    process.exit(1)
}

const email = 'aeiou@mail.com'
const passwords = ['password', '123456', '12345678', 'admin', 'test', 'aeiou', 'aeiou@mail.com']

async function tryLogin() {
    const { createClient } = await import('@supabase/supabase-js')
    const supabase = createClient(supabaseUrl, supabaseKey)

    console.log(`Attempting login for ${email}...`)

    for (const password of passwords) {
        process.stdout.write(`Trying password: "${password}" ... `)
        const { error } = await supabase.auth.signInWithPassword({
            email,
            password,
        })

        if (error) {
            console.log('Failed')
        } else {
            console.log('SUCCESS! \n')
            console.log(`Password is: ${password}`)
            return
        }
    }

    console.log('All attempts failed.')
}

void tryLogin()
