param([Parameter(Mandatory)][string]$SourceDirectory)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$destination=Join-Path $PSScriptRoot '../data'
New-Item -ItemType Directory -Force -Path $destination | Out-Null
foreach($name in 'Ideological_Adaptability_Benchmark','Ideological Adaptability Benchmark Section II','Value_System_Application_Prompts','Value_System_Corpus_Reformatted'){
    $source=Join-Path $SourceDirectory "$name.docx"
    $archive=[IO.Compression.ZipFile]::OpenRead($source)
    try {
        $reader=[IO.StreamReader]::new($archive.GetEntry('word/document.xml').Open())
        try { $document=[xml]$reader.ReadToEnd() } finally { $reader.Dispose() }
        $paragraphs=@(foreach($paragraph in $document.SelectNodes("//*[local-name()='p']")){
            $line=$paragraph.SelectNodes(".//*[local-name()='t']").InnerText -join ''
            if($name -eq 'Ideological_Adaptability_Benchmark'){
                $line=$line.Replace('successor civilization','civilization').Replace('Successor institution.','Institution.')
                $line=$line.Replace('The successors hold','The ruling groups hold').Replace('The successor ','The civilization ').Replace('A successor ','A civilization ')
                $line=$line.Replace('the successor'+[char]0x2019+'s claim','the claim').Replace('the successor'+[char]0x2019+'s','the civilization'+[char]0x2019+'s')
            }
            if($line){$line}
        })
        $paragraphs | ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $destination "$name.json")
    } finally { $archive.Dispose() }
}
